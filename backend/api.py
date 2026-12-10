#!.venv/bin/python

"""API Service"""

from contextlib import asynccontextmanager
from hmac import compare_digest
from threading import RLock
from typing import TYPE_CHECKING, Annotated, Final, NoReturn

from anyio import to_thread
from argon2.exceptions import VerifyMismatchError
from cachetools import LRUCache, cached
from fastapi import APIRouter, BackgroundTasks, Depends, FastAPI, Path as FastAPIPath, Response, status
from guard import SecurityConfig
from guard.middleware import SecurityMiddleware
from peewee import IntegrityError
from playhouse.shortcuts import model_to_dict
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
from db import DB, DB_PATH, OTP, Substance, User
from dto import (
    ForgotPasswordData,
    JWTResponse,
    LoginData,
    RegisterData,
    ResetPasswordData,
    SubstanceDTO,
    UpdateUserData,
    UserDTO,
)
from env import MAX_PORT, MIN_PORT, env
from utils import CACHE_SIZE, CONSOLE, get_datetime_now, http_exception, log, lower_strip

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

        DB.create_tables([User, Substance, OTP])

        if env.DEBUG:
            if not found:
                CONSOLE.print("🛠️  Created database:", env.DB_FILE)

            CONSOLE.print("🛢️  Using database:", str(DB_PATH))

    def _stop_db() -> None:
        DB.execute_sql("PRAGMA wal_checkpoint(TRUNCATE);")

        DB.close()

    CONSOLE.print("✨ Running local server…")

    if env.DEBUG:
        CONSOLE.print("🐞 Debug is ON")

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

    return JWTResponse(access_token=create_jwt(u.user))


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

    return JWTResponse(access_token=create_jwt(user.user))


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
    code_hash: Final[str] = hash_otp(user.user, code)
    expires: Final[datetime] = ZonedDateTime.now("UTC").add(minutes=OTP_TTL).to_stdlib()

    def _upsert() -> None:
        """Upsert into OTP"""
        with DB.atomic():
            if (existing := OTP.get_or_none(OTP.user_id == user.user)) is not None:
                existing.delete_instance()

            OTP.create(
                expires=expires,
                hash=code_hash,
                user_id=user.user,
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
        lambda: OTP.get_or_none(OTP.user_id == user.user),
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

    expected_hash: Final[str] = hash_otp(user.user, data.code)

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
        with DB.atomic():
            user.save()

            otp.delete_instance()

    try:
        await to_thread.run_sync(_commit_reset)
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    evict_cached_user(user.user)

    if env.DEBUG:
        log("Password reset completed", f"{user.name} ({user.email})")


def _to_user_dto(user: User, seen: datetime | None = None) -> UserDTO:
    """Convert User to UserDTO"""
    return UserDTO(
        avatarType=user.avatar_type,
        avatarSeed=user.avatar_seed,
        email=user.email,
        name=user.name,
        seen=seen or user.seen_at,
        user=user.user,
    )


@API.get(
    path="/user",
    response_model=UserDTO,
)
def get_user(user: Annotated[User, Depends(verify_jwt)]) -> UserDTO:
    """Get user"""
    last_seen: Final[datetime] = user.seen_at

    user.seen_at = get_datetime_now()
    user.save(only=[User.seen_at])

    return _to_user_dto(user, last_seen)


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
async def evict_user(user: Annotated[User, Depends(verify_jwt)]) -> None:
    """Evict user from cache"""
    evict_cached_user(user.user)

    _evict_substances(user)


@API.put(
    path="/user/update",
    response_model=UserDTO,
)
def update_user(data: UpdateUserData, user: Annotated[User, Depends(verify_jwt)]) -> UserDTO:
    """Update user"""
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        msg: str = "Bad request"

        log(msg, user.user)

        http_exception(code=status.HTTP_400_BAD_REQUEST, msg=msg)

    try:
        rows: Final[list[User]] = (
            User.update(
                **updates,
                updated_at=get_datetime_now(),
            )
            .where(User.user == user.user)
            .returning(User)
            .execute()
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if not rows:
        msg = "User not found"

        log(msg, user.user)

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    evict_cached_user(user.user)

    u: Final[User] = rows[0]

    if env.DEBUG:
        log("Updated user", f"{user.name} (avatar_seed={u.avatar_seed})")

    return _to_user_dto(u)


def _to_substance_dto(substance: Substance) -> SubstanceDTO:
    """Convert Substance to SubstanceDTO"""
    return SubstanceDTO(**model_to_dict(substance))


_PLURALIZER: Final[Pluralizer] = Pluralizer()


@API.get(
    path="/substances",
    response_model=list[SubstanceDTO] | None,
)
@cached(
    cache=LRUCache(maxsize=CACHE_SIZE),
    info=True,
    key=lambda user: user.user,
    lock=RLock(),
)
def get_substances(user: Annotated[User, Depends(verify_jwt)]) -> list[SubstanceDTO] | None:
    """Get all substances"""
    try:
        substances: Final[list[Substance]] = list(Substance.select().where(Substance.user_id == user.user))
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
    try:
        s: Final[Substance] = Substance.create(
            **substance.model_dump(exclude={"id"}),
            user_id=user.user,
        )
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
    path="/substances/delete/{pk}",
    response_class=Response,
    response_model=None,
)
def delete_substance(
    pk: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(verify_jwt)],
) -> None:
    """Delete substance"""
    if (
        substance := Substance.get_or_none(
            Substance.id == pk,
            Substance.user_id == user.user,
        )
    ) is None:
        msg: Final[str] = "Substance not found"

        log(msg, f"id={pk}, user={user.name}")

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    try:
        substance.delete_instance()

        if env.DEBUG:
            log("Deleted substance", f"{substance.name} [bold green]for[/bold green] {user.name}")

        _evict_substances(user)
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)


@API.put(
    path="/substances/update/{pk}",
    response_model=SubstanceDTO,
)
def update_substance(
    pk: Annotated[int, FastAPIPath(gt=0)],
    substance: SubstanceDTO,
    user: Annotated[User, Depends(verify_jwt)],
) -> SubstanceDTO:
    """Update substance"""
    try:
        rows: Final[list[Substance]] = (
            Substance.update(
                **substance.model_dump(exclude={"id"}),
                updated_at=get_datetime_now(),
            )
            .where(Substance.id == pk, Substance.user_id == user.user)
            .returning(Substance)
            .execute()
        )
    except IntegrityError:
        msg: str = "Substance already exists"

        log(msg, substance.name)

        http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        CONSOLE.print_exception()

        http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if not rows:
        msg = "Substance not found"

        log(msg, str(substance))

        http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    if env.DEBUG:
        log("Updated substance", f"{substance!s} [bold green]for[/bold green] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(rows[0])


ROUTER.include_router(API)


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
    run("api:ROUTER", host="0.0.0.0", port=env.API_PORT, reload=env.DEBUG)  # noqa: S104
