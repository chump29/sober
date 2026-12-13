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
from peewee import SQL, IntegrityError, prefetch
from pluralizer import Pluralizer
from pydantic import Field, TypeAdapter, ValidationError
from secure import ContentSecurityPolicy, Secure
from secure.middleware import SecureASGIMiddleware
from semver import Version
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
from db import DB, DB_PATH, OTP, Streak, Substance, User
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


@asynccontextmanager
async def _lifespan(_: FastAPI) -> AsyncGenerator:
    """Handle FastAPI lifespan"""

    def _start_db() -> None:
        found: Final[bool] = DB_PATH.exists()

        DB_PATH.parent.mkdir(parents=True, exist_ok=True)

        DB.connect()

        DB.create_tables(
            [
                User,
                Substance,
                Streak,
                OTP,
            ]
        )

        if env.DEBUG:
            if not found:
                CONSOLE.print("🛠️  Created database:", env.DB_FILE)

            CONSOLE.print("🛢️  Using database:", str(DB_PATH))

    def _stop_db() -> None:
        DB.execute_sql("PRAGMA wal_checkpoint(TRUNCATE);")

        DB.close()

    CONSOLE.print("✨ Running local server…")

    if env.DEBUG:
        CONSOLE.print("🐞 Debug is [bold green]ON[/bold green]")

    await to_thread.run_sync(_start_db)

    yield

    if env.DEBUG:
        CONSOLE.print("🛢️  Closing database")

    await to_thread.run_sync(_stop_db)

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
        whitelist=env.IPS,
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
async def register_user(data: RegisterData) -> JWTResponse:
    """Register user"""
    email: Final[str] = lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is not None:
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

    try:
        u: Final[User] = await to_thread.run_sync(
            lambda: User.create(
                email=email,
                name=data.name,
                password=password,
            ),
        )
    except IntegrityError:
        msg = "Invalid registration"

        log(msg, str(data))

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Registered user", f"{data.name} ({data.email})")

    return JWTResponse(access_token=create_jwt(u.user_id))


@API.post(
    path="/auth/login",
    response_model=JWTResponse,
)
async def login_user(data: LoginData) -> JWTResponse:
    """Log in user"""
    email: Final[str] = lower_strip(data.email)

    user: User | None = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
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

        await to_thread.run_sync(user.save)

    if env.DEBUG:
        log("Logged in", f"{user.name} ({user.email})")

    return JWTResponse(access_token=create_jwt(user.user_id))


@API.post(
    path="/auth/forgot",
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_202_ACCEPTED,
)
async def forgot(data: ForgotPasswordData, background_tasks: BackgroundTasks) -> None:
    """Generate and send OTP"""
    email: Final[str] = lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is None:
        log("Forgot password (unknown email)", str(data))

        return

    code: Final[str] = generate_otp()
    code_hash: Final[str] = hash_otp(user.user_id, code)
    expires: Final[datetime] = ZonedDateTime.now("UTC").add(minutes=OTP_TTL).to_stdlib()

    def _upsert() -> None:
        """Upsert into OTP"""
        with DB.atomic():
            if (existing := OTP.get_or_none(OTP.user == user)) is not None:
                existing.delete_instance()

            OTP.create(
                expires=expires,
                hash=code_hash,
                user=user,
            )

    try:
        await to_thread.run_sync(_upsert)
    except Exception:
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
async def reset(data: ResetPasswordData) -> None:
    """Reset OTP"""
    email: Final[str] = lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is None:
        log("Password reset (unknown email)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    otp: Final[OTP | None] = await to_thread.run_sync(
        lambda: OTP.get_or_none(OTP.user == user),
    )

    if otp is None:
        log("Password reset (no active OTP)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    if otp.expires <= get_datetime_now() or otp.attempts >= OTP_ATTEMPTS:
        await to_thread.run_sync(otp.delete_instance)

        log("Password reset (expired or locked OTP)", str(data))

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    user_id: Final[str] = user.user_id

    expected_hash: Final[str] = hash_otp(user_id, data.code)

    if not compare_digest(otp.hash, expected_hash):
        otp.attempts += 1

        if otp.attempts >= OTP_ATTEMPTS:
            await to_thread.run_sync(otp.delete_instance)
        else:
            await to_thread.run_sync(otp.save)

        log("Password reset (wrong OTP)", f"{data!s}, attempts={otp.attempts}")

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    user.password = await to_thread.run_sync(
        PH.hash,
        data.password.get_secret_value(),
    )

    def _commit_reset() -> None:
        """Commit reset"""
        with DB.atomic():
            user.save()

            otp.delete_instance()

    try:
        await to_thread.run_sync(_commit_reset)
    except Exception:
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
def get_user(user: Annotated[User, Depends(verify_jwt)]) -> UserDTO:
    """Get user"""
    dto: Final[UserDTO] = _to_user_dto(user)

    user.seen_at = get_datetime_now()
    user.save(only=[User.seen_at])  # mutate

    return dto


def _evict_substances(user: User) -> None:
    """Evict user's substances from cache"""
    key: Final[tuple[str]] = get_substances.cache_key(user)

    if get_substances.cache_lock is not None:
        with get_substances.cache_lock:
            get_substances.cache.pop(key, None)


@API.delete(
    path="/user/evict",
    response_class=Response,
    response_model=None,
)
def evict_user(user: Annotated[User, Depends(verify_jwt)]) -> None:
    """Evict user from cache"""
    evict_cached_user(user.user_id)

    _evict_substances(user)


@API.patch(
    path="/user/update",
    response_model=UserDTO,
)
def update_user(data: UpdateUserData, user: Annotated[User, Depends(verify_jwt)]) -> UserDTO:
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
        u: Final[User | None] = next(
            iter(
                User.update(
                    **updates,
                    updated_at=get_datetime_now(),
                )
                .where(User.user_id == user_id)
                .returning(User)
                .execute()
            ),
            None,
        )
    except Exception:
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
@cached(
    cache=LRUCache(maxsize=CACHE_SIZE),
    info=True,
    key=lambda user: user.user_id,
    lock=RLock(),
)
def get_substances(user: Annotated[User, Depends(verify_jwt)]) -> list[SubstanceDTO] | None:
    """Get all substances"""
    try:
        substances: Final[list[Substance]] = list(
            prefetch(
                Substance.select().where(Substance.user == user),
                Streak.select().order_by(
                    SQL("end_date IS NOT NULL"),
                    SQL("start_date DESC"),
                ),
            )
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if (count := len(substances)) == 0:
        return None

    if env.DEBUG:
        log("Got", f"{_PLURALIZER.pluralize('substance', count, True)} [bold green]for[/bold green] {user.name}")

    return [_to_substance_dto(substance) for substance in substances]


@API.post(
    path="/substances/add",
    response_model=SubstanceDTO,
    status_code=status.HTTP_201_CREATED,
)
def add_substance(
    substance: SubstanceDTO,
    user: Annotated[User, Depends(verify_jwt)],
) -> SubstanceDTO:
    """Add substance"""

    def _create() -> Substance:
        """Create Substance"""
        with DB.atomic():
            created: Final[Substance] = Substance.create(
                **substance.model_dump(exclude={"id", "streaks"}),
                user=user,
            )

            streak: Final[Streak] = Streak.create(substance=created)

            created.streaks = [streak]

            return created

    try:
        s: Final[Substance] = _create()
    except IntegrityError:
        msg = "Substance already exists"

        log(msg, substance.name)

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Added substance", f"{s!s} [bold green]for[/bold green] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.delete(
    path="/substances/delete/{substance_id}",
    response_class=Response,
    response_model=None,
)
def delete_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(verify_jwt)],
) -> None:
    """Delete substance"""
    user_name: Final[str] = user.name

    if (
        substance := Substance.get_or_none(
            Substance.id == substance_id,
            Substance.user == user,
        )
    ) is None:
        msg: Final[str] = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user_name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    try:
        substance.delete_instance()

        if env.DEBUG:
            log("Deleted substance", f"{substance.name} [bold green]for[/bold green] {user_name}")

        _evict_substances(user)
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)


@API.patch(
    path="/substances/reset/{substance_id}",
    response_model=SubstanceDTO,
)
def reset_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(verify_jwt)],
) -> SubstanceDTO:
    """Reset streak"""
    if (
        substance := Substance.get_or_none(
            Substance.id == substance_id,
            Substance.user == user,
        )
    ) is None:
        msg: Final[str] = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user.name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    now: Final[datetime] = get_datetime_now()

    def _reset() -> Substance:
        """Reset Substance"""
        with DB.atomic():
            Streak.update(
                end_date=now,
                updated_at=now,
            ).where(
                Streak.substance == substance,
                SQL("end_date IS NULL"),
            ).execute()

            Streak.create(
                start_date=now,
                substance=substance,
            )

            substance.updated_at = now
            substance.save(only=[Substance.updated_at])

            substance.streaks = list(
                Streak.select()
                .where(Streak.substance == substance)
                .order_by(
                    SQL("end_date IS NOT NULL"),
                    SQL("start_date DESC"),
                )
            )

            return substance

    try:
        s: Final[Substance] = _reset()
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if env.DEBUG:
        log("Reset substance", f"{s!s} [bold green]for[/bold green] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.patch(
    path="/substances/update/{substance_id}",
    response_model=SubstanceDTO,
)
def update_substance(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    substance: SubstanceDTO,
    user: Annotated[User, Depends(verify_jwt)],
) -> SubstanceDTO:
    """Update substance"""
    try:
        s: Final[Substance | None] = next(
            iter(
                Substance.update(
                    **substance.model_dump(exclude={"id", "streaks"}),
                    updated_at=get_datetime_now(),
                )
                .where(
                    Substance.id == substance_id,
                    Substance.user == user,
                )
                .returning(Substance)
                .execute()
            ),
            None,
        )
    except IntegrityError:
        msg: str = "Substance already exists"

        log(msg, f"substance_id={substance_id}, name={substance.name}")

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if not s:
        msg = "Substance not found"

        log(msg, str(substance))

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    s.streaks = list(
        Streak.select()
        .where(Streak.substance == s)
        .order_by(
            SQL("end_date IS NOT NULL"),
            SQL("start_date DESC"),
        )
    )

    if env.DEBUG:
        log("Updated substance", f"{s!s} [bold green]for[/bold green] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.patch(
    path="/substances/update/{substance_id}/streak",
    response_model=SubstanceDTO,
)
def update_substance_streak(
    substance_id: Annotated[int, FastAPIPath(gt=0)],
    data: UpdateStreakData,
    user: Annotated[User, Depends(verify_jwt)],
) -> SubstanceDTO:
    """Update streak date"""
    if (
        substance := Substance.get_or_none(
            Substance.id == substance_id,
            Substance.user == user,
        )
    ) is None:
        msg: str = "Substance not found"

        log(msg, f"substance_id={substance_id}, user={user.name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    last_ended: Final[Streak | None] = (
        Streak.select()
        .where(Streak.substance == substance, SQL("end_date IS NOT NULL"))
        .order_by(SQL("end_date DESC"))
        .first()
    )

    if last_ended is not None and last_ended.end_date is not None and data.start_date < last_ended.end_date:
        msg = "Start date cannot be before previous streak end date"

        log(msg, f"substance_id={substance_id}")

        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=msg,
        )

    now: Final[datetime] = get_datetime_now()

    def _update() -> int:
        """Update streak"""
        with DB.atomic():
            count: Final[int] = (
                Streak.update(
                    start_date=data.start_date,
                    updated_at=now,
                )
                .where(
                    Streak.substance == substance,
                    SQL("end_date IS NULL"),
                )
                .execute()
            )

            if count > 0:
                substance.updated_at = now
                substance.save(only=[Substance.updated_at])

            return count

    try:
        updated_count: Final[int] = _update()
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if updated_count == 0:
        msg = "Active streak not found"

        log(msg, f"substance_id={substance_id}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    substance.streaks = list(
        Streak.select()
        .where(Streak.substance == substance)
        .order_by(
            SQL("end_date IS NOT NULL"),
            SQL("start_date DESC"),
        ),
    )

    if env.DEBUG:
        log("Updated streak", f"substance_id={substance_id} [bold green]for[/bold green] {substance.name}")

    _evict_substances(user)

    return _to_substance_dto(substance)


ROUTER.include_router(API)


# * NOTE: uses X-Email header
def _bypass_jwt(x_email: Annotated[str | None, Header()] = None) -> User:
    """Bypass JWT"""
    if not x_email:
        http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg="Email not specified",
        )

    user: Final[User | None] = User.get_or_none(User.email == lower_strip(x_email))

    if user is None:
        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg="DISABLE_AUTH is enabled, no user found",
        )

    return user


if env.DISABLE_AUTH:
    if env.DEBUG:
        CONSOLE.print("🔑 Disable Auth is [bold green]ON[/bold green]")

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
        CONSOLE.print("[bold][red]❌ Validation Error:[/bold] Port must be 1024-65535[/red]")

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
        host="0.0.0.0",  # noqa: S104
        port=env.API_PORT,
        reload=env.DEBUG,
    )
