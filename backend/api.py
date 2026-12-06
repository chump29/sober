#!.venv/bin/python

# pylint: disable=broad-exception-caught

"""API Service"""

from contextlib import asynccontextmanager
from datetime import timedelta
from decimal import Decimal
from email.headerregistry import Address
from email.message import EmailMessage
from enum import CONTINUOUS, UNIQUE, IntEnum, auto, verify
from hashlib import sha256
from hmac import compare_digest, new as hmac_new
from html import escape
from os import urandom
from pathlib import Path
from secrets import randbelow
from string import Template
from threading import RLock
from typing import TYPE_CHECKING, Annotated, Final, NoReturn, TypedDict, final
from uuid import uuid4

from aiosmtplib import send
from anyio import to_thread
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from cachetools import LRUCache, cached
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Path as FastAPIPath, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from guard import SecurityConfig
from guard.middleware import SecurityMiddleware
from jwt import InvalidTokenError, decode, encode
from mjml import mjml_to_html
from nh3 import clean
from peewee import (
    AutoField,
    BooleanField,
    CharField,
    DecimalField,
    ForeignKeyField,
    IntegerField,
    IntegrityError,
    Model as DatabaseModel,
    SqliteDatabase,
)
from playhouse.shortcuts import model_to_dict
from playhouse.sqlite_ext import ISODateTimeField  # ty: ignore[missing-module-member] # pyright: ignore[reportAttributeAccessIssue] # pylint: disable=line-too-long
from pluralizer import Pluralizer
from pydantic import (
    AwareDatetime,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    SecretStr,
    StrictInt,
    StrictStr,
    TypeAdapter,
    ValidationError,
    field_validator,
)
from pydantic.main import BaseModel as DTOModel
from rich.console import Console
from rich.traceback import install as catch_exceptions
from secure import ContentSecurityPolicy, Secure
from secure.middleware import SecureASGIMiddleware
from semver import Version
from uvicorn import run
from whenever import Instant, OffsetDateTime, ZonedDateTime

from env import MAX_PORT, MIN_PORT, env

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator, Mapping
    from datetime import datetime

_CONSOLE: Final[Console] = Console()

catch_exceptions()

_DIR: Final[Path] = env.DB_PATH.resolve()

_DB_PATH: Final[Path] = (_DIR / env.DB_FILE).resolve()

if not _DB_PATH.is_relative_to(_DIR):
    MSG: Final[str] = "Invalid DB path"

    raise ValueError(MSG)

DB: Final[SqliteDatabase] = SqliteDatabase(
    database=str(_DB_PATH),
    pragmas={
        "busy_timeout": 3000,
        "foreign_keys": True,
        "journal_mode": "WAL",
        "synchronous": "NORMAL",
    },
)


class DBModel(DatabaseModel):
    """Base database model"""

    class Meta:
        """Metadata"""

        abstract = True
        database: SqliteDatabase = DB


@verify(CONTINUOUS, UNIQUE)
class CostType(IntEnum):
    """CostType lookup"""

    DAY = auto()
    WEEK = auto()
    MONTH = auto()
    YEAR = auto()


@verify(CONTINUOUS, UNIQUE)
class StatsType(IntEnum):
    """StatsType lookup"""

    NONE = 0
    ALCOHOL = auto()
    CANNABIS = auto()
    OPIOIDS = auto()
    SEDATIVES = auto()
    SMOKING = auto()
    STIMULANTS = auto()


def _get_datetime_now() -> datetime:
    """Get current UTC datetime"""
    return ZonedDateTime.now("UTC").to_stdlib()


def _format_datetime(date_time: datetime) -> str:
    """Format UTC datetime"""
    dt = OffsetDateTime(date_time)

    return dt.format("MM/DD/YY '@' HH:mm:ss")


def _shorten(user: str) -> str:
    """Shorten UUID"""
    return user[:7]


_MAX_LEN_STR: Final[int] = 64

_MAX_LEN_EMAIL: Final[int] = 254

_MAX_LEN_UUID: Final[int] = 32


@final
class User(DBModel):
    """User database model"""

    created_at = ISODateTimeField(default=_get_datetime_now)
    email = CharField(max_length=_MAX_LEN_EMAIL, unique=True)
    id = AutoField()
    seen_at = ISODateTimeField(default=_get_datetime_now)
    name = CharField(max_length=_MAX_LEN_STR)
    password = CharField()
    # * NOTE: using CharField instead of UUIDField for convenience
    user = CharField(max_length=_MAX_LEN_UUID, default=lambda: uuid4().hex, unique=True)

    def __str__(self: User) -> str:
        """Show User data as string"""
        return (
            f"name={self.name}, email={self.email}, user={_shorten(self.user)}, "
            f"created_at={_format_datetime(self.created_at)}, seen_at={_format_datetime(self.seen_at)}"
        )

    def __repr__(self: User) -> str:
        """Show User data as string representation"""
        return str(self)


@final
class DecimalFieldToDecimal(DecimalField):
    """Convert to Decimal instead of str"""

    def python_value(self, value: str | Decimal | None) -> Decimal | None:
        """Convert to Decimal with two digits"""
        return (
            Decimal(value).quantize(Decimal("0.01")) if value is not None and not isinstance(value, Decimal) else value
        )


@final
class Substance(DBModel):
    """Substance database model"""

    cost = DecimalFieldToDecimal(auto_round=True, decimal_places=2, default=Decimal)
    cost_type = IntegerField(default=CostType.DAY.value)
    created_at = ISODateTimeField(default=_get_datetime_now)
    date = ISODateTimeField(default=_get_datetime_now)
    id = AutoField()
    name = CharField(max_length=_MAX_LEN_STR)
    show_coin = BooleanField(default=False)
    show_cost = BooleanField(default=False)
    show_decimals = BooleanField(default=True)
    show_time = BooleanField(default=True)
    stats_type = IntegerField(default=StatsType.NONE.value)
    updated_at = ISODateTimeField(default=_get_datetime_now)
    user_id = ForeignKeyField(
        backref="substances",
        column_name="user_id",
        field=User.user,
        model=User,
        on_delete="CASCADE",
    )

    def __str__(self: Substance) -> str:
        """Show Substance data as string"""
        return (
            f"name={self.name}, user={_shorten(self.__data__['user_id'])}, "
            f"created_at={_format_datetime(self.created_at)}, updated_at={_format_datetime(self.updated_at)}, "
            f"date={_format_datetime(self.date)}, "
            f"show_coin={self.show_coin}, show_cost={self.show_cost}, show_decimals={self.show_decimals}, "
            f"show_time={self.show_time}, cost={self.cost}, cost_type={CostType(self.cost_type)}, "
            f"stats_type={StatsType(self.stats_type)}"
        )

    def __repr__(self: Substance) -> str:
        """Show Substance data as string representation"""
        return str(self)


Substance.add_index(
    Substance.user_id,
    Substance.name,
    unique=True,
)


@final
class OTP(DBModel):
    """OTP database model"""

    attempts = IntegerField(default=0)
    hash = CharField(max_length=_MAX_LEN_STR)
    expires = ISODateTimeField()
    id = AutoField()
    user_id = ForeignKeyField(
        backref="otp",
        column_name="user_id",
        field=User.user,
        model=User,
        on_delete="CASCADE",
        unique=True,
    )

    def __str__(self: OTP) -> str:
        """Show OTP data as string"""
        return (
            f"attempts={self.attempts}, hash={_shorten(self.hash)}, "
            f"expires={_format_datetime(self.expires)}, user={_shorten(self.__data__['user_id'])}"
        )

    def __repr__(self: OTP) -> str:
        """Show OTP data as string representation"""
        return str(self)


class BaseValidation(DTOModel):
    """Base domain model"""

    model_config = ConfigDict(
        extra="ignore",
        frozen=True,
        validate_by_name=True,
    )


@final
class UserDTO(BaseValidation):
    """User domain model"""

    email: EmailStr
    name: StrictStr = Field(max_length=_MAX_LEN_STR)
    seen: AwareDatetime
    user: StrictStr = Field(max_length=_MAX_LEN_UUID)

    def __str__(self: UserDTO) -> str:
        """Show UserDTO data as string"""
        return f"email={self.email}, name={self.name}, seen={_format_datetime(self.seen)}, user={_shorten(self.user)}"

    def __repr__(self: UserDTO) -> str:
        """Show UserDTO data as string representation"""
        return str(self)


type DecimalToFloat = Annotated[Decimal, PlainSerializer(float, return_type=float)]


def sanitize(name: str) -> str:
    """Sanitize name"""
    return clean(name, tags=set()).replace("&amp;", "&").strip()


def _log(msg: str, info: str | None = None) -> None:
    """Log to console"""
    if not env.DEBUG:
        return

    s: Final[str] = f"[bold green]{msg}[/bold green]"

    _CONSOLE.log(s if not info else f"{s}: [cyan]{info}[/cyan]")


_SKEW: Final[timedelta] = timedelta(seconds=5)


@final
class SubstanceDTO(BaseValidation):
    """Substance domain model"""

    cost: DecimalToFloat = Field(decimal_places=2, ge=0.0)
    cost_type: StrictInt = Field(alias="costType", gt=0, le=len(CostType))
    date: AwareDatetime
    id: StrictInt | None = Field(gt=0, default=None)
    name: StrictStr = Field(max_length=_MAX_LEN_STR)
    show_coin: bool = Field(alias="showCoin")
    show_cost: bool = Field(alias="showCost")
    show_decimals: bool = Field(alias="showDecimals")
    show_time: bool = Field(alias="showTime")
    stats_type: StrictInt = Field(alias="statsType", ge=0, le=len(StatsType))

    @field_validator("name", mode="before")  # must be first decorator
    @classmethod
    def sanitize_name(cls: type[SubstanceDTO], name: str) -> str:
        """Sanitize name"""
        return sanitize(name)

    @field_validator("date")  # must be first decorator
    @classmethod
    def date_lte(cls: type[SubstanceDTO], date: AwareDatetime) -> AwareDatetime:
        """Check date"""
        if date > _get_datetime_now() + _SKEW:
            msg: Final[str] = "Date cannot be in the future"

            _log(msg, _format_datetime(date))

            raise ValueError(msg)

        return date

    def __str__(self: SubstanceDTO) -> str:
        """Show SubstanceDTO data as string"""
        return (
            f"name={self.name}, date={self.date}, "
            f"showCoin={self.show_coin}, showCost={self.show_cost}, showDecimals={self.show_decimals}, "
            f"showTime={self.show_time}, cost={self.cost}, costType={CostType(self.cost_type).name.title()}, "
            f"statsType={StatsType(self.stats_type).name.title()}"
        )

    def __repr__(self: SubstanceDTO) -> str:
        """Show SubstanceDTO data as string representation"""
        return str(self)


_MIN_LEN_STR: Final[int] = 8


class LoginData(BaseValidation):
    """Login data"""

    email: EmailStr
    password: SecretStr = Field(min_length=_MIN_LEN_STR, max_length=_MAX_LEN_STR)

    def __str__(self: LoginData) -> str:
        """Show LoginData data as string"""
        return f"email={self.email}"

    def __repr__(self: LoginData) -> str:
        """Show LoginData data as string representation"""
        return str(self)


@final
class RegisterData(LoginData):
    """Registration data"""

    name: StrictStr = Field(min_length=1, max_length=_MAX_LEN_STR)

    @field_validator("name", mode="before")  # must be first decorator
    @classmethod
    def sanitize_name(cls: type[RegisterData], name: str) -> str:
        """Sanitize display name"""
        return sanitize(name)

    def __str__(self: RegisterData) -> str:
        """Show RegisterData data as string"""
        return f"{super().__str__()}, name={self.name}"

    def __repr__(self: RegisterData) -> str:
        """Show RegisterData data as string representation"""
        return str(self)


@final
class JWTResponse(BaseValidation):
    """JWT Response"""

    access_token: StrictStr = Field(min_length=1)
    token_type: StrictStr = Field(default="Bearer")

    def __str__(self: JWTResponse) -> str:
        """Show JWTResponse data as string"""
        return f"access_token={_shorten(self.access_token)}, token_type={self.token_type}"

    def __repr__(self: JWTResponse) -> str:
        """Show JWTResponse data as string representation"""
        return str(self)


@final
class ForgotPasswordData(BaseValidation):
    """Forgot password data"""

    email: EmailStr

    def __str__(self: ForgotPasswordData) -> str:
        """Show ForgotPasswordData as string"""
        return f"email={self.email}"

    def __repr__(self: ForgotPasswordData) -> str:
        """Show ForgotPasswordData as string representation"""
        return str(self)


_OTP_LEN: Final[int] = 6


@final
class ResetPasswordData(LoginData):
    """Reset password data"""

    code: StrictStr = Field(min_length=_OTP_LEN, max_length=_OTP_LEN, pattern=rf"^\d{{{_OTP_LEN}}}$")

    def __str__(self: ResetPasswordData) -> str:
        """Show ResetPasswordData as string"""
        return super().__str__()

    def __repr__(self: ResetPasswordData) -> str:
        """Show ResetPasswordData as string representation"""
        return str(self)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncGenerator:
    """Handle FastAPI lifespan"""

    def _start_db() -> None:
        found: Final[bool] = _DB_PATH.exists()

        _DB_PATH.parent.mkdir(parents=True, exist_ok=True)

        DB.connect()

        DB.create_tables([User, Substance, OTP])

        if env.DEBUG:
            if not found:
                _CONSOLE.print("🛠️  Created database:", env.DB_FILE)

            _CONSOLE.print("🛢️  Using database:", str(_DB_PATH))

    def _stop_db() -> None:
        DB.execute_sql("PRAGMA wal_checkpoint(TRUNCATE);")

        DB.close()

    _CONSOLE.print("✨ Running local server…")

    if env.DEBUG:
        _CONSOLE.print("🐞 Debug is ON")

    await to_thread.run_sync(_start_db)

    yield

    if env.DEBUG:
        _CONSOLE.print("🛢️  Closing database")

    await to_thread.run_sync(_stop_db)

    if env.DEBUG:
        _CONSOLE.print("🛑 Stopping server")


ROUTER: Final[FastAPI] = FastAPI(
    docs_url="/docs",
    lifespan=lifespan,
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


def _http_exception(
    code: int,
    msg: str | None = None,
    headers: Mapping[str, str] | None = None,
) -> NoReturn:
    """Raise HTTP exception"""
    raise HTTPException(
        detail=msg,
        headers=headers,
        status_code=code,
    )


_ALG: Final[str] = "HS256"


def _verify_jwt(token: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())]) -> User:
    """Verify JWT"""
    try:
        payload = decode(
            jwt=token.credentials,
            key=env.JWT_KEY,
            algorithms=[_ALG],
            options={
                "require": ["aud", "exp", "iat", "iss", "sub"],
                "verify_aud": True,
                "verify_exp": True,
                "verify_iat": True,
                "verify_iss": True,
                "verify_sub": True,
            },
            leeway=5,
            audience=env.NAME,
            issuer=env.NAME,
        )
    except InvalidTokenError as e:
        if env.DEBUG:
            _CONSOLE.print(f"[bold][red]❌ JWT Error:[/bold] {e}[/red]")

        _http_exception(
            code=status.HTTP_401_UNAUTHORIZED,
            msg=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        )
    else:
        sub = payload.get("sub")

        if not isinstance(sub, str) or not sub.strip():
            msg = "Invalid sub"

            _log(msg)

            _http_exception(
                code=status.HTTP_401_UNAUTHORIZED,
                msg=msg,
                headers={"WWW-Authenticate": "Bearer"},
            )

        user: Final[User | None] = _get_user(sub)

        if user is None:
            msg = "User not found"

            _log(msg, sub)

            _http_exception(
                code=status.HTTP_404_NOT_FOUND,
                msg=msg,
            )

        return user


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

        _log("Got version", env.VERSION)
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    return env.VERSION


API: Final[APIRouter] = APIRouter(prefix="/api")


class JWTPayload(TypedDict):
    """JWT payload"""

    aud: str
    exp: int
    iat: int
    iss: str
    sub: str


def _create_jwt(user: str) -> str:
    """Create JWT"""
    now: Final[Instant] = Instant.now()

    payload: Final[JWTPayload] = {
        "aud": env.NAME,
        "exp": now.add(hours=24).timestamp(),
        "iat": now.timestamp(),
        "iss": env.NAME,
        "sub": user,
    }

    return encode(
        algorithm=_ALG,
        key=env.JWT_KEY,
        payload={**payload},
    )


def _lower_strip(s: str) -> str:
    """Lowercase and strip string"""
    return s.lower().strip()


_PH: Final[PasswordHasher] = PasswordHasher()


@API.post(
    path="/auth/register",
    response_model=JWTResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_user(data: RegisterData) -> JWTResponse:
    """Register user"""
    email: Final[str] = _lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is not None:
        msg: str = "Invalid registration"

        _log(msg, str(data))

        _http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )

    password: Final[str] = await to_thread.run_sync(
        _PH.hash,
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

        _log(msg, str(data))

        _http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    _log("Registered user", f"{data.name} ({data.email})")

    return JWTResponse(access_token=_create_jwt(u.user))


_DUMMY_HASH: Final[str] = _PH.hash(urandom(16).hex())


@API.post(
    path="/auth/login",
    response_model=JWTResponse,
)
async def login_user(data: LoginData) -> JWTResponse:
    """Log in user"""
    email: Final[str] = _lower_strip(data.email)

    user: User | None = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    try:
        await to_thread.run_sync(
            _PH.verify,
            user.password if user else _DUMMY_HASH,
            data.password.get_secret_value(),
        )
    except VerifyMismatchError:
        user = None

    if user is None:
        msg: Final[str] = "Invalid credentials"

        _log(msg, str(data))

        _http_exception(
            code=status.HTTP_401_UNAUTHORIZED,
            msg=msg,
            headers={"WWW-Authenticate": "Bearer"},
        )

    if _PH.check_needs_rehash(user.password):
        user.password = await to_thread.run_sync(
            _PH.hash,
            data.password.get_secret_value(),
        )

        await to_thread.run_sync(user.save)

    _log("Logged in", f"{user.name} ({user.email})")

    return JWTResponse(access_token=_create_jwt(user.user))


def _generate_otp() -> str:
    """Generate OTP"""
    return f"{randbelow(10**_OTP_LEN):0{_OTP_LEN}d}"


def _hash_otp(user: str, code: str) -> str:
    """Hash OTP"""
    return hmac_new(
        digestmod=sha256,
        key=env.OTP_KEY.encode(),
        msg=f"{user}:{code}".encode(),
    ).hexdigest()


_TEMPLATE: Final[Template] = Template(
    mjml_to_html(Path(__file__).with_name("email.mjml").read_text()).html,
)


_OTP_TTL: Final[int] = 10


async def _send_otp(to: str, name: str, code: str) -> None:
    """Send OTP via SMTP"""
    message: Final[EmailMessage] = EmailMessage()
    message["From"] = Address(
        display_name=env.MAIL_NAME,
        addr_spec=env.MAIL_FROM,
    )
    message["To"] = to
    message["Subject"] = f"Your {env.MAIL_NAME} OTP Code"

    message.set_content(
        f"Hi {name},\n\n"
        f"Here's your verification code to reset your password: {code}\n\n"
        f"This code expires in {_OTP_TTL} minutes. Please don't share it with anyone.\n\n"
        "Didn't request a password reset? You can safely ignore this email.",
    )

    message.add_alternative(
        _TEMPLATE.substitute(  # must be first parameter
            name=escape(name),
            code=escape(code),
            ttl=_OTP_TTL,
        ),
        subtype="html",
    )

    await send(
        message,  # must be first parameter
        hostname="in-v3.mailjet.com",
        password=env.MAILJET_PRIVATE,
        port=587,
        start_tls=True,
        timeout=10,
        username=env.MAILJET_PUBLIC,
    )


@API.post(
    path="/auth/forgot",
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_202_ACCEPTED,
)
async def forgot(data: ForgotPasswordData) -> None:
    """Generate and send OTP"""
    email: Final[str] = _lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is None:
        _log("Forgot password (unknown email)", str(data))

        return

    code: Final[str] = _generate_otp()
    code_hash: Final[str] = _hash_otp(user.user, code)
    expires: Final[datetime] = ZonedDateTime.now("UTC").add(minutes=_OTP_TTL).to_stdlib()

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

        await _send_otp(
            to=user.email,
            name=user.name,
            code=code,
        )
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    _log("Sent OTP", f"{user.email}")


_OTP_ATTEMPTS: Final[int] = 3


_INVALID: Final[str] = "Invalid or expired code"


@API.post(
    path="/auth/reset",
    response_class=Response,
    response_model=None,
    status_code=status.HTTP_204_NO_CONTENT,
)
async def reset(data: ResetPasswordData) -> None:
    """Reset OTP"""
    email: Final[str] = _lower_strip(data.email)

    user: Final[User | None] = await to_thread.run_sync(
        lambda: User.get_or_none(User.email == email),
    )

    if user is None:
        _log("Password reset (unknown email)", str(data))

        _http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    otp: Final[OTP | None] = await to_thread.run_sync(
        lambda: OTP.get_or_none(OTP.user_id == user.user),
    )

    if otp is None:
        _log("Password reset (no active OTP)", str(data))

        _http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    if otp.expires <= _get_datetime_now() or otp.attempts >= _OTP_ATTEMPTS:
        await to_thread.run_sync(otp.delete_instance)

        _log("Password reset (expired or locked OTP)", str(data))

        _http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    expected_hash: Final[str] = _hash_otp(user.user, data.code)

    if not compare_digest(otp.hash, expected_hash):
        otp.attempts += 1

        if otp.attempts >= _OTP_ATTEMPTS:
            await to_thread.run_sync(otp.delete_instance)
        else:
            await to_thread.run_sync(otp.save)

        _log("Password reset (wrong OTP)", f"{data!s}, attempts={otp.attempts}")

        _http_exception(
            code=status.HTTP_400_BAD_REQUEST,
            msg=_INVALID,
        )

    user.password = await to_thread.run_sync(
        _PH.hash,
        data.password.get_secret_value(),
    )

    def _commit_reset() -> None:
        with DB.atomic():
            user.save()

            otp.delete_instance()

    try:
        await to_thread.run_sync(_commit_reset)
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    _evict_user(user.user)

    _log("Password reset completed", f"{user.name} ({user.email})")


_CACHE_SIZE: Final[int] = 32


@cached(
    cache=LRUCache(maxsize=_CACHE_SIZE),
    info=True,
    lock=RLock(),
)
def _get_user(user: str) -> User | None:
    """Get user"""
    return User.get_or_none(User.user == user)


@API.get(
    path="/user",
    response_model=UserDTO,
)
def get_user(user: Annotated[User, Depends(_verify_jwt)]) -> UserDTO:
    """Get user"""
    last_seen: Final[datetime] = user.seen_at

    user.seen_at = _get_datetime_now()
    user.save(only=[User.seen_at])

    return UserDTO(
        email=user.email,
        name=user.name,
        seen=last_seen,
        user=user.user,
    )


def _evict_user(user: str) -> None:
    """Evict user from cache"""
    key: Final[tuple[str]] = _get_user.cache_key(user)

    if _get_user.cache_lock is not None:
        with _get_user.cache_lock:
            _get_user.cache.pop(key, None)

        _log("Evicted", user)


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
async def evict_user(user: Annotated[User, Depends(_verify_jwt)]) -> None:
    """Evict user from cache"""
    _evict_user(user.user)

    _evict_substances(user)


def _to_substance_dto(substance: Substance) -> SubstanceDTO:
    """Convert Substance to SubstanceDTO"""
    return SubstanceDTO(**model_to_dict(substance))


_PLURALIZER: Final[Pluralizer] = Pluralizer()


@API.get(
    path="/substances",
    response_model=list[SubstanceDTO] | None,
)
@cached(
    cache=LRUCache(maxsize=_CACHE_SIZE),
    info=True,
    key=lambda user: user.user,
    lock=RLock(),
)
def get_substances(user: Annotated[User, Depends(_verify_jwt)]) -> list[SubstanceDTO] | None:
    """Get all substances"""
    try:
        substances: Final[list[Substance]] = list(Substance.select().where(Substance.user_id == user.user))
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if (count := len(substances)) == 0:
        return None

    _log("Got", f"{_PLURALIZER.pluralize('substance', count, True)} [bold green]for[/bold green] {user.name}")

    return [_to_substance_dto(substance) for substance in substances]


@API.post(
    path="/substances/add",
    response_model=SubstanceDTO,
    status_code=status.HTTP_201_CREATED,
)
def add_substance(
    substance: SubstanceDTO,
    user: Annotated[User, Depends(_verify_jwt)],
) -> SubstanceDTO:
    """Add substance"""
    try:
        s: Final[Substance] = Substance.create(**substance.model_dump(exclude={"id"}), user_id=user.user)
    except IntegrityError:
        msg = "Substance already exists"

        _log(msg, substance.name)

        _http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    _log("Added substance", f"{s!s} [bold green]for[/bold green] {user.name}")

    _evict_substances(user)

    return _to_substance_dto(s)


@API.delete(
    path="/substances/delete/{pk}",
    response_class=Response,
    response_model=None,
)
def delete_substance(
    pk: Annotated[int, FastAPIPath(gt=0)],
    user: Annotated[User, Depends(_verify_jwt)],
) -> None:
    """Delete substance"""
    if (substance := Substance.get_or_none(Substance.id == pk, Substance.user_id == user.user)) is None:
        msg: Final[str] = "Substance not found"

        _log(msg, f"id={pk}, user={user.name}")

        _http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    try:
        substance.delete_instance()

        _log("Deleted substance", f"{substance.name} [bold green]for[/bold green] {user.name}")

        _evict_substances(user)
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)


@API.put(
    path="/substances/update/{pk}",
    response_model=SubstanceDTO,
)
def update_substance(
    pk: Annotated[int, FastAPIPath(gt=0)],
    substance: SubstanceDTO,
    user: Annotated[User, Depends(_verify_jwt)],
) -> SubstanceDTO:
    """Update substance"""
    try:
        rows: Final[list[Substance]] = (
            Substance.update(**substance.model_dump(exclude={"id"}), updated_at=_get_datetime_now())
            .where(Substance.id == pk, Substance.user_id == user.user)
            .returning(Substance)
            .execute()
        )
    except IntegrityError:
        msg: str = "Substance already exists"

        _log(msg, substance.name)

        _http_exception(
            code=status.HTTP_409_CONFLICT,
            msg=msg,
        )
    except Exception:
        _CONSOLE.print_exception()

        _http_exception(status.HTTP_500_INTERNAL_SERVER_ERROR)

    if not rows:
        msg = "Substance not found"

        _log(msg, str(substance))

        _http_exception(
            code=status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    _log("Updated substance", f"{substance!s} [bold green]for[/bold green] {user.name}")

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
        _CONSOLE.print("[bold][red]❌ Validation Error:[/bold] Port must be 1024-65535[/red]")

        return False

    return True


def _invalid_port(port: int) -> NoReturn:
    """Invalid port"""
    msg: Final[str] = f"Invalid port: {port}"

    raise ValueError(msg)


try:
    if not _validate_port(env.API_PORT):
        _invalid_port(env.API_PORT)

    _log("Got port", str(env.API_PORT))
except Exception as e:
    _CONSOLE.print_exception()

    raise SystemExit(1) from e

get_version()  # precache

if __name__ == "__main__":
    run("api:ROUTER", host="0.0.0.0", port=env.API_PORT, reload=env.DEBUG)  # noqa: S104
