"""Utilities"""

from enum import CONTINUOUS, UNIQUE, IntEnum, auto, verify
from html import unescape
from typing import TYPE_CHECKING, Final, NoReturn
from unicodedata import normalize

from fastapi import HTTPException
from nh3 import clean
from rich.console import Console
from rich.traceback import install as catch_exceptions
from whenever import OffsetDateTime, ZonedDateTime

from env import MIN_LEN_SECRET, env

if TYPE_CHECKING:
    from collections.abc import Mapping
    from datetime import datetime

# region Constants

CACHE_SIZE: Final[int] = 32

LEN_UUID: Final[int] = MIN_LEN_SECRET  # * NOTE: no dashes

MAX_LEN_EMAIL: Final[int] = 254

MAX_LEN_STR: Final[int] = 64

MAX_LEN_PASSWORD: Final[int] = 97

MIN_LEN_STR: Final[int] = 8

OTP_LEN: Final[int] = 6

UUID_PATTERN: Final[str] = r"(?i)^[\da-f]{12}4[\da-f]{3}[89ab][\da-f]{15}$"

# endregion

# region Logging

CONSOLE: Final[Console] = Console()

catch_exceptions()


def log(msg: str, info: str | None = None) -> None:
    """Log to console"""
    if not env.DEBUG:
        return

    s: Final[str] = f"[bold green]{msg}[/]"

    CONSOLE.log(s if not info else f"{s}: [cyan]{info}[/]")


# endregion

# region Enums


@verify(CONTINUOUS, UNIQUE)
class CostType(IntEnum):
    """CostType lookup"""

    DAY = 0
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


@verify(CONTINUOUS, UNIQUE)
class AvatarType(IntEnum):
    """AvatarType lookup"""

    GLASS = 0
    LANDSCAPE = auto()
    WAVES = auto()


# endregion

# region Helpers


def get_datetime_now() -> datetime:
    """Get current UTC datetime"""
    return ZonedDateTime.now("UTC").round("second", mode="floor").to_stdlib()


def format_datetime(date_time: datetime) -> str:
    """Format UTC datetime"""
    dt: Final[OffsetDateTime] = OffsetDateTime(date_time)

    return dt.format("MM/DD/YY '@' HH:mm:ss")


def http_exception(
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


def lower_strip(s: str) -> str:
    """Lowercase and strip string"""
    return s.lower().strip()


def sanitize(name: str) -> str:
    """Sanitize name"""
    unescaped: str = unescape(name)

    cleaned: Final[str] = clean(unescaped, tags=set())  # * NOTE: will re-encode HTML entities

    unescaped = unescape(cleaned)

    normalized: Final[str] = normalize("NFC", unescaped)

    return " ".join(normalized.split())  # * NOTE: clean up whitespace


def shorten(s: str | None) -> str | None:
    """Shorten string"""
    return s[:7] if s else None


# endregion
