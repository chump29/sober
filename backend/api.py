#!.venv/bin/python

"""API Service"""

from contextlib import asynccontextmanager
from hmac import compare_digest
from threading import RLock
from typing import TYPE_CHECKING, Annotated, Final, NoReturn

from anyio import to_thread
from argon2.exceptions import VerifyMismatchError
from cachetools import LRUCache, cached
from fastapi import APIRouter, BackgroundTasks, Depends, FastAPI, Header, Path as FastAPIPath, Response, status
from guard import SecurityConfig
from guard.middleware import SecurityMiddleware
from pluralizer import Pluralizer
from pydantic import Field, TypeAdapter, ValidationError
from secure import ContentSecurityPolicy, Secure
from secure.middleware import SecureASGIMiddleware
from semver import Version
from sqlalchemy import ScalarResult, delete, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload
from uvicorn import run
from whenever import ZonedDateTime

from auth import (
    DUMMY_HASH,
    OTP_ATTEMPTS,
    OTP_TTL,
    PH,
    create_jwt,
    evict_cached_user,
    generate_otp,
    hash_otp,
    send_otp,
    verify_jwt,
)
from db import DB_PATH, ENGINE, OTP, Streak, Substance, User, create_tables, get_db
from dto import (
    ForgotPasswordData,
    JWTResponse,
    LoginData,
    RegisterData,
    ResetPasswordData,
    SubstanceDTO,
    UpdateStreakData,
    UpdateUserData,
    UserDTO,
)
from env import MAX_PORT, MIN_PORT, env
from utils import CACHE_SIZE, CONSOLE, get_datetime_now, http_exception, log, lower_strip, shorten

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator
    from datetime import datetime

    from sqlalchemy.ext.asyncio import AsyncSession


@asynccontextmanager
async def _lifespan(_: FastAPI) -> AsyncGenerator[None]:
    """Handle FastAPI lifespan"""
    if env.DEBUG:
        CONSOLE.print("🐞 Debug is [bold green]ON[/]")

    found: Final[bool] = DB_PATH.exists()

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    await create_tables()

    if env.DEBUG:
        if not found:
            CONSOLE.print("🛠️  Created database:", env.DB_FILE)

        CONSOLE.print("🛢️  Using database:", str(DB_PATH))

    CONSOLE.print("✨ Running local server…")

    yield

    if env.DEBUG:
        CONSOLE.print("🛢️  Closing database")

    async with ENGINE.begin() as conn:
        await conn.execute(text("PRAGMA wal_checkpoint(TRUNCATE)"))

    await ENGINE.dispose()

    if env.DEBUG:
        CONSOLE.print("🛑 Stopping server")


ROUTER: Final[FastAPI] = FastAPI(
    docs_url="/docs",
    lifespan=_lifespan,
    openapi_url="/openapi.json",
    redoc_url="/redoc",
)

ROUTER.add_middleware(
    SecurityMiddleware,
    config=SecurityConfig(
        enable_penetration_detection=False,
        enable_redis=False,
        rate_limit=100,
        whitelist=tuple(env.IPS) if env.IPS else None,
    ),
)
ROUTER.add_middleware(
    SecureASGIMiddleware,
    secure=Secure(
        corp=None,
        csp=(
            ContentSecurityPolicy()
            .default_src("'self'")
            .font_src("'self'", "https://fonts.gstatic.com")
            .script_src("'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'")
            .style_src("'self'", "https://cdn.jsdelivr.net", "https://fonts.googleapis.com", "'unsafe-inline'")
            .img_src(
                "'self'",
                "data:",
                "https://cdn.jsdelivr.net",
                "https://fastapi.tiangolo.com",
                "https://cdn.redoc.ly",
            )
            .worker_src("'self'", "blob:")
        ),
    ),
)


@ROUTER.get(
    path="/version",
    response_model=str | None,
)
@cached(
    cache=LRUCache(maxsize=1),
    info=True,
    lock=RLock(),
)
def get_version() -> str | None:
    """Get version"""

    def _invalid_version(version: str) -> NoReturn:
        """Invalid version"""
        msg: Final[str] = f"Invalid version: {version}"

        raise ValueError(msg)

    try:
        if not Version.is_valid(env.VERSION):
            _invalid_version(env.VERSION)

        if env.DEBUG:
            log("Got version", env.VERSION)
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    return env.VERSION


API: Final[APIRouter] = APIRouter(prefix="/api")


@API.post(
    path="/auth/register",
    response_model=JWTResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_user(
    data: RegisterData,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> JWTResponse:
    """Register user"""
    email: Final[str] = lower_strip(data.email)

    user_id: Final[int | None] = await db.scalar(
        select(User.id).where(User.email == email),
    )

    if user_id is not None:
        msg: str = "Invalid registration"

        log(msg, str(data))

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )

    password: Final[str] = await to_thread.run_sync(
        PH.hash,
        data.password.get_secret_value(),
    )

    u: Final[User] = User(
        email=email,
        name=data.name,
        password=password,
    )

    try:
        db.add(u)

        await db.commit()
    except IntegrityError:
        await db.rollback()

        msg = "Invalid registration"

        log(msg, str(data))

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Registered user", f"{data.name} ({data.email})")

    return JWTResponse(access_token=create_jwt(u.user_id))


@API.post(
    path="/auth/login",
    response_model=JWTResponse,
)
async def login_user(
    data: LoginData,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> JWTResponse:
    """Log in user"""
    email: Final[str] = lower_strip(data.email)

    user: User | None = await db.scalar(
        select(User).where(User.email == email),
    )

    try:
        await to_thread.run_sync(
            PH.verify,
            user.password if user else DUMMY_HASH,
            data.password.get_secret_value(),
        )
    except VerifyMismatchError:
        user = None

    if user is None:
        msg: Final[str] = "Invalid credentials"

        log(msg, str(data))

        http_exception(
            code=status.HTTP_401_UNAUTHORIZED,
            msg=msg,
            headers={"WWW-Authenticate": "Bearer"},
        )

    if PH.check_needs_rehash(user.password):
        user.password = await to_thread.run_sync(
            PH.hash,
            data.password.get_secret_value(),
        )

        await db.commit()

    if env.DEBUG:
        log("Logged in", f"{user.name} ({user.email})")

    return JWTResponse(access_token=create_jwt(user.user_id))


@API.post(
    path="/auth/forgot",
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_202_ACCEPTED,
)
async def forgot(
    data: ForgotPasswordData,
    background_tasks: BackgroundTasks,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Generate and send OTP"""
    email: Final[str] = lower_strip(data.email)

    user: Final[User | None] = await db.scalar(
        select(User).where(User.email == email),
    )

    if user is None:
        log("Forgot password (unknown email)", str(data))

        return

    code: Final[str] = generate_otp()
    code_hash: Final[str] = hash_otp(user.user_id, code)
    expires: Final[datetime] = ZonedDateTime.now("UTC").add(minutes=OTP_TTL).to_stdlib()

    try:
        await db.execute(delete(OTP).where(OTP.user_id == user.user_id))

        db.add(
            OTP(
                expires=expires,
                hash=code_hash,
                user=user,
            ),
        )

        await db.commit()
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    background_tasks.add_task(
        send_otp,
        to=user.email,
        name=user.name,
        code=code,
    )

    if env.DEBUG:
        log("Queued OTP", user.email)


_INVALID: Final[str] = "Invalid or expired code"


@API.post(
    path="/auth/reset",
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_204_NO_CONTENT,
)
async def reset(
    data: ResetPasswordData,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Reset OTP"""
    email: Final[str] = lower_strip(data.email)

    user: Final[User | None] = await db.scalar(
        select(User).where(User.email == email),
    )

    if user is None:
        log("Password reset (unknown email)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    otp: Final[OTP | None] = await db.scalar(
        select(OTP).where(OTP.user_id == user.user_id),
    )

    if otp is None:
        log("Password reset (no active OTP)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    if otp.expires <= get_datetime_now() or otp.attempts >= OTP_ATTEMPTS:
        await db.delete(otp)

        await db.commit()

        log("Password reset (expired or locked OTP)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    user_id: Final[str] = user.user_id

    expected_hash: Final[str] = hash_otp(user_id, data.code)

    if not compare_digest(otp.hash, expected_hash):
        otp.attempts += 1

        attempts: Final[int] = otp.attempts  # capture

        if attempts >= OTP_ATTEMPTS:
            await db.delete(otp)

        await db.commit()

        log("Password reset (wrong OTP)", f"{data!s}, attempts={otp.attempts}")

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    user.password = await to_thread.run_sync(
        PH.hash,
        data.password.get_secret_value(),
    )

    try:
        await db.delete(otp)

        await db.commit()
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    evict_cached_user(user_id)

    if env.DEBUG:
        log("Password reset completed", f"{user.name} ({user.email})")


def _to_user_dto(user: User) -> UserDTO:
    """Convert User to UserDTO"""
    return UserDTO.model_validate(user)


@API.get(
    path="/user",
    response_model=UserDTO,
)
async def get_user(
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> UserDTO:
    """Get user"""
    now: Final[datetime] = get_datetime_now()

    await db.execute(
        update(User).where(User.user_id == user.user_id).values(seen_at=now),
    )

    await db.commit()

    user.seen_at = now

    return _to_user_dto(user)


_SUBSTANCES_CACHE: Final[LRUCache[str, list[SubstanceDTO] | None]] = LRUCache(maxsize=CACHE_SIZE)
_SUBSTANCES_LOCK: Final[RLock] = RLock()


def _evict_substances(user: User) -> None:
    """Evict user's substances from cache"""
    with _SUBSTANCES_LOCK:
        _SUBSTANCES_CACHE.pop(user.user_id, None)


@API.delete(
    path="/user/evict",
    response_class=Response,
    response_model=None,
)
async def evict_user(
    user: Annotated[User, Depends(verify_jwt)],
) -> None:
    """Evict user from cache"""
    evict_cached_user(user.user_id)

    _evict_substances(user)


@API.patch(
    path="/user/update",
    response_model=UserDTO,
)
async def update_user(
    data: UpdateUserData, user: Annotated[User, Depends(verify_jwt)], db: Annotated[AsyncSession, Depends(get_db)]
) -> UserDTO:
    """Update user"""
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        msg: str = "Bad request"

        log(msg, str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=msg,
        )

    user_id: Final[str] = user.user_id

    try:
        u: Final[User | None] = await db.scalar(
            update(User)
            .where(User.user_id == user_id)
            .values(
                **updates,
                updated_at=get_datetime_now(),
            )
            .returning(User)
        )

        await db.commit()
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if not u:
        msg = "User not found"

        log(msg, shorten(user_id))

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    evict_cached_user(user_id)

    if env.DEBUG:
        log("Updated user", f"{u.name} (avatar_seed={u.avatar_seed})")

    return _to_user_dto(u)


def _to_substance_dto(substance: Substance) -> SubstanceDTO:
    """Convert Substance to SubstanceDTO"""
    return SubstanceDTO.model_validate(substance)


_PLURALIZER: Final[Pluralizer] = Pluralizer()


@API.get(
    path="/substances",
    response_model=list[SubstanceDTO] | None,
)
async def get_substances(
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[SubstanceDTO] | None:
    """Get all substances"""
    user_id: Final[str] = user.user_id

    with _SUBSTANCES_LOCK:
        if user_id in _SUBSTANCES_CACHE:
            return _SUBSTANCES_CACHE[user_id]

    try:
        result: ScalarResult[Substance] = await db.scalars(
            select(Substance).options(selectinload(Substance.streaks)).where(Substance.user_id == user_id),
        )

        substances: Final[list[Substance]] = list(result.all())
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if (count := len(substances)) == 0:
        with _SUBSTANCES_LOCK:
            _SUBSTANCES_CACHE[user_id] = None

        return None

    if env.DEBUG:
        num_substances: Final[str] = _PLURALIZER.pluralize(
            word="substance",
            count=count,
            inclusive=True,
        )

        log("Got", f"{num_substances} [bold green]for[/] {user.name}")

    for substance in substances:
        substance.streaks = _sort_streaks(substance.streaks)

    dtos: Final[list[SubstanceDTO]] = [_to_substance_dto(substance) for substance in substances]

    with _SUBSTANCES_LOCK:
        _SUBSTANCES_CACHE[user_id] = dtos

    return dtos


@API.post(
    path="/substances/add",
    response_model=SubstanceDTO,
    status_code=status.HTTP_201_CREATED,
)
async def add_substance(
    substance: SubstanceDTO,
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SubstanceDTO:
    """Add substance"""
    user_id: Final[str] = user.user_id

    user_name: Final[str] = user.name

    created: Final[Substance] = Substance(
        **substance.model_dump(exclude={"id", "streaks"}),
        user_id=user_id,
    )

    streak: Final[Streak] = Streak()

    created.streaks = [streak]

    try:
        db.add(created)

        await db.commit()
    except IntegrityError:
        await db.rollback()

        msg = "Substance already exists"

        log(msg, substance.name)

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Added substance", f"{created!s} [bold green]for[/] {user_name}")

    _evict_substances(user)

    return _to_substance_dto(created)


@API.delete(
    path="/substances/delete/{substance_id}",
    response_class=Response,
    response_model=None,
)
async def delete_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Delete substance"""
    user_name: Final[str] = user.name

    substance: Final[Substance | None] = await db.scalar(
        select(Substance).where(
            Substance.id == substance_id,
            Substance.user_id == user.user_id,
        ),
    )

    if substance is None:
        msg: Final[str] = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user_name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    substance_name: Final[str] = substance.name  # capture

    try:
        await db.delete(substance)

        await db.commit()

        if env.DEBUG:
            log("Deleted substance", f"{substance_name} [bold green]for[/] {user_name}")

        _evict_substances(user)
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)


def _sort_streaks(streaks: list[Streak]) -> list[Streak]:
    """Sort streaks (active streak, then start_date)"""
    return sorted(
        streaks,
        key=lambda s: (s.end_date is not None, -s.start_date.timestamp()),
    )


async def _load_substance_with_streaks(db: AsyncSession, substance_id: int) -> Substance | None:
    """Get substance with streaks"""
    substance: Final[Substance | None] = await db.scalar(
        select(Substance)
        .options(selectinload(Substance.streaks))
        .where(Substance.id == substance_id)
        .execution_options(populate_existing=True),
    )

    if substance is not None:
        substance.streaks = _sort_streaks(substance.streaks)

    return substance


@API.patch(
    path="/substances/reset/{substance_id}",
    response_model=SubstanceDTO,
)
async def reset_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SubstanceDTO:
    """Reset streak"""
    substance_exists: Final[int | None] = await db.scalar(
        select(Substance.id).where(
            Substance.id == substance_id,
            Substance.user_id == user.user_id,
        ),
    )

    if substance_exists is None:
        msg: str = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user.name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    now: Final[datetime] = get_datetime_now()

    try:
        await db.execute(
            update(Streak)
            .where(Streak.substance_id == substance_id, Streak.end_date.is_(None))
            .values(end_date=now, updated_at=now),
        )

        db.add(
            Streak(
                start_date=now,
                substance_id=substance_id,
            )
        )

        await db.execute(update(Substance).where(Substance.id == substance_id).values(updated_at=now))

        await db.commit()
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    s: Final[Substance | None] = await _load_substance_with_streaks(db, substance_id)

    if s is None:
        log(
            "Failed to reload substance after reset",
            f"substance_id={substance_id}, user={user.name}",
        )

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Reset substance", f"{s!s} [bold green]for[/] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.patch(
    path="/substances/update/{substance_id}",
    response_model=SubstanceDTO,
)
async def update_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    substance: SubstanceDTO,
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SubstanceDTO:
    """Update substance"""
    user_id: Final[str] = user.user_id

    user_name: Final[str] = user.name

    try:
        updated_id: Final[int | None] = await db.scalar(
            update(Substance)
            .where(
                Substance.id == substance_id,
                Substance.user_id == user_id,
            )
            .values(
                **substance.model_dump(exclude={"id", "streaks"}),
                updated_at=get_datetime_now(),
            )
            .returning(Substance.id),
        )
        await db.commit()
    except IntegrityError:
        await db.rollback()

        msg: str = "Substance already exists"

        log(msg, f"substance_id={substance_id}, name={substance.name}")

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if updated_id is None:
        msg = "Substance not found"

        log(msg, str(substance))

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    s: Final[Substance | None] = await _load_substance_with_streaks(db, substance_id)

    if s is None:
        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Updated substance", f"{s!s} [bold green]for[/] {user_name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.patch(
    path="/substances/update/{substance_id}/streak",
    response_model=SubstanceDTO,
)
async def update_substance_streak(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    data: UpdateStreakData,
    user: Annotated[User, Depends(verify_jwt)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SubstanceDTO:
    """Update streak date"""
    substance_name: Final[str | None] = await db.scalar(
        select(Substance.name).where(
            Substance.id == substance_id,
            Substance.user_id == user.user_id,
        ),
    )

    if substance_name is None:
        msg: str = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user.name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    last_ended: Final[Streak | None] = await db.scalar(
        select(Streak)
        .where(
            Streak.substance_id == substance_id,
            Streak.end_date.is_not(None),
        )
        .order_by(Streak.end_date.desc())
        .limit(1),
    )

    if last_ended is not None and last_ended.end_date is not None and data.start_date < last_ended.end_date:
        msg = "Start date cannot be before previous streak end date"

        log(msg, f"substance_id={substance_id}")

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=msg,
        )

    now: Final[datetime] = get_datetime_now()

    try:
        updated_streak_id: Final[int | None] = await db.scalar(
            update(Streak)
            .where(
                Streak.substance_id == substance_id,
                Streak.end_date.is_(None),
            )
            .values(
                start_date=data.start_date,
                updated_at=now,
            )
            .returning(Streak.id),
        )

        if updated_streak_id is not None:
            await db.execute(
                update(Substance).where(Substance.id == substance_id).values(updated_at=now),
            )

        await db.commit()
    except Exception:
        await db.rollback()

        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if updated_streak_id is None:
        msg = "Active streak not found"

        log(msg, f"substance_id={substance_id}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    s: Final[Substance | None] = await _load_substance_with_streaks(db, substance_id)

    if s is None:
        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Updated streak", f"substance_id={substance_id} [bold green]for[/] {substance_name}")

    _evict_substances(user)

    return _to_substance_dto(s)


ROUTER.include_router(API)


# * NOTE: uses X-Email header
async def _bypass_jwt(
    db: Annotated[AsyncSession, Depends(get_db)],
    x_email: Annotated[str | None, Header()] = None,
) -> User:
    """Bypass JWT"""
    if not x_email:
        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg="Email not specified",
        )

    user: Final[User | None] = await db.scalar(
        select(User).where(User.email == lower_strip(x_email)),
    )

    if user is None:
        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg="DISABLE_AUTH is enabled, no user found",
        )

    return user


if env.DISABLE_AUTH:
    if env.DEBUG:
        CONSOLE.print("🔑 Disable Auth is [bold green]ON[/]")

    ROUTER.dependency_overrides[verify_jwt] = _bypass_jwt


@ROUTER.get(
    "/favicon.ico",
    include_in_schema=False,
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_204_NO_CONTENT,
)
async def get_favicon() -> None:
    """Ignore favicon"""


def _validate_port(port: int) -> bool:
    """Validate port number"""
    try:
        TypeAdapter(Annotated[int, Field(ge=MIN_PORT, le=MAX_PORT, strict=True)]).validate_python(port)
    except ValidationError:
        CONSOLE.print("[red][bold]❌ Validation Error:[/] Port must be 1024-65535[/]")

        return False

    return True


def _invalid_port(port: int) -> NoReturn:
    """Invalid port"""
    msg: Final[str] = f"Invalid port: {port}"

    raise ValueError(msg)


try:
    if not _validate_port(env.API_PORT):
        _invalid_port(env.API_PORT)

    if env.DEBUG:
        log("Got port", str(env.API_PORT))
except Exception as e:
    CONSOLE.print_exception()

    raise SystemExit(1) from e

get_version()  # precache

if __name__ == "__main__":
    run(
        app="api:ROUTER",
        host="0.0.0.0",
        port=env.API_PORT,
        reload=env.DEBUG,
    )
