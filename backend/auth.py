"""Authorization"""

from email.headerregistry import Address
from email.message import EmailMessage
from hashlib import sha256
from hmac import new as hmac_new
from html import escape
from os import urandom
from pathlib import Path
from secrets import randbelow
from string import Template
from threading import RLock
from typing import TYPE_CHECKING, Annotated, Final, TypedDict

from aiosmtplib import send
from argon2 import PasswordHasher
from cachetools import LRUCache
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError, decode, encode
from mjml import mjml_to_html
from sqlalchemy import select
from whenever import Instant

from db import User, get_db
from dto import UserDTO
from env import env
from utils import AUTH_SCHEME, CACHE_SIZE, CONSOLE, OTP_LEN, http_exception, log, shorten

if TYPE_CHECKING:
    from datetime import datetime

    from sqlalchemy.ext.asyncio import AsyncSession

# region Constants


_ALG: Final = "HS256"

_BEARER: Final = HTTPBearer()

# ^ OOO
PH: Final = PasswordHasher()

DUMMY_HASH: Final = PH.hash(urandom(16).hex())

OTP_ATTEMPTS: Final = 3

OTP_TTL: Final = 10

# endregion Constants

# region Caching


_USER_CACHE: Final[LRUCache[str, UserDTO]] = LRUCache(maxsize=CACHE_SIZE)
_USER_LOCK: Final = RLock()


async def _get_cached_user(
    *,
    db: AsyncSession,
    user_id: str,
) -> UserDTO | None:
    """Get user"""
    with _USER_LOCK:
        if user_id in _USER_CACHE:
            return _USER_CACHE[user_id]

    user = await db.scalar(
        select(User).where(User.user_id == user_id),
    )

    if user is not None:
        dto = UserDTO.model_validate(user)

        with _USER_LOCK:
            _USER_CACHE[user_id] = dto

        return dto

    return None


def update_seen_at(
    *,
    user_id: str,
    seen_at: datetime,
) -> UserDTO | None:
    """Update seen_at"""
    with _USER_LOCK:
        if (cached_user := _USER_CACHE.get(user_id)) is not None:
            dto = cached_user.model_copy(update={"seen": seen_at})

            _USER_CACHE[user_id] = dto

            return dto

    return None


def evict_cached_user(user_id: str) -> None:
    """Evict user from cache"""
    with _USER_LOCK:
        _USER_CACHE.pop(user_id, None)

    if env.DEBUG:
        log("Evicted", shorten(user_id))


# endregion Caching

# region JWT


class JWTPayload(TypedDict):
    """JWT payload"""

    aud: str
    exp: int
    iat: int
    iss: str
    sub: str


def create_jwt(user_id: str) -> str:
    """Create JWT"""
    now = Instant.now()

    payload: JWTPayload = {
        "aud": env.NAME,
        "exp": now.add(hours=24).timestamp(),
        "iat": now.timestamp(),
        "iss": env.NAME,
        "sub": user_id,
    }

    return encode(
        algorithm=_ALG,
        key=env.JWT_KEY.get_secret_value(),
        payload={**payload},
    )


async def verify_jwt(
    *,
    token: Annotated[HTTPAuthorizationCredentials, Depends(_BEARER)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> UserDTO:
    """Verify JWT"""
    try:
        payload = decode(
            jwt=token.credentials,
            key=env.JWT_KEY.get_secret_value(),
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
            CONSOLE.print(f"[red][bold]❌ JWT Error:[/] {e}[/]")

        http_exception(
            status.HTTP_401_UNAUTHORIZED,
            msg=str(e),
            headers={"WWW-Authenticate": AUTH_SCHEME},
        )

    sub = payload.get("sub")

    if not isinstance(sub, str) or not sub.strip():
        msg = "Invalid sub"

        log(msg)

        http_exception(
            status.HTTP_401_UNAUTHORIZED,
            msg=msg,
            headers={"WWW-Authenticate": AUTH_SCHEME},
        )

    user = await _get_cached_user(
        db=db,
        user_id=sub,
    )

    if user is None:
        msg = "User not found"

        log(msg, sub)

        http_exception(
            status.HTTP_404_NOT_FOUND,
            msg=msg,
        )

    return user


# endregion JWT

# region OTP


def generate_otp() -> str:
    """Generate OTP"""
    return f"{randbelow(10**OTP_LEN):0{OTP_LEN}d}"


def hash_otp(
    *,
    user_id: str,
    code: str,
) -> str:
    """Hash OTP"""
    return hmac_new(
        digestmod=sha256,
        key=env.OTP_KEY.get_secret_value().encode(),
        msg=f"{user_id}:{code}".encode(),
    ).hexdigest()


_TEMPLATE: Final = Template(
    mjml_to_html(Path(__file__).with_name("email.mjml").read_text()).html,
)


async def send_otp(
    *,
    to: str,
    name: str,
    code: str,
) -> None:
    """Send OTP via SMTP"""
    message = EmailMessage()
    message["From"] = Address(
        display_name=env.MAIL_NAME,
        addr_spec=env.MAIL_FROM,
    )
    message["To"] = to
    message["Subject"] = f"Your {env.MAIL_NAME} OTP Code"

    message.set_content(
        f"Hi {name},\n\n"
        f"Here's your verification code to reset your password: {code}\n\n"
        f"This code expires in {OTP_TTL} minutes. Please don't share it with anyone.\n\n"
        "Didn't request a password reset? You can safely ignore this email.",
    )

    message.add_alternative(
        _TEMPLATE.substitute(  # must be first parameter
            name=escape(name),
            code=escape(code),
            ttl=OTP_TTL,
        ),
        subtype="html",
    )

    try:
        await send(
            message,  # must be first parameter
            hostname="in-v3.mailjet.com",
            password=env.MAILJET_PRIVATE.get_secret_value(),
            port=587,
            start_tls=True,
            timeout=10,
            username=env.MAILJET_PUBLIC.get_secret_value(),
        )
    except Exception:
        CONSOLE.print_exception()
    else:
        if env.DEBUG:
            log("Sent OTP", to)


# endregion OTP
