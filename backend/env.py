#!.venv/bin/python

"""Handle environment variables"""

from pathlib import Path
from typing import Final

from box import Box
from loadfig import pyproject as load_pyproject
from venvalid import bool_, int_, list_, path_, str_, venvalid
from venvalid.dotenv import load_env_file


class _PyProjectProjectBox(Box):
    """Typed box for [project]"""

    name: str
    version: str


class _PyProjectBox(Box):
    """Typed box for pyproject.toml"""

    project: _PyProjectProjectBox


_pyproject: Final[_PyProjectBox] = _PyProjectBox(load_pyproject(), frozen_box=True)

load_env_file(".env.local", override=True)

MIN_PORT: Final[int] = 1024
MAX_PORT: Final[int] = 65_535

MIN_LEN_SECRET: Final[int] = 32


class EnvBox(Box):
    """Typed box for env vars"""

    API_PORT: int
    DB_FILE: str
    DB_PATH: Path
    DEBUG: bool
    DISABLE_AUTH: bool
    IPS: list[str]
    JWT_KEY: str
    MAIL_FROM: str
    MAIL_NAME: str
    MAILJET_PRIVATE: str
    MAILJET_PUBLIC: str
    NAME: str
    OTP_KEY: str
    PRODUCTION: bool
    VERSION: str


def _is_non_empty(value: str) -> bool:
    """Strip whitespace before checking truthiness"""
    return bool(value.strip())


def _is_valid_secret(value: str) -> bool:
    """Secret length must be >= MIN_LEN_SECRET"""
    return len(value.strip()) >= MIN_LEN_SECRET


env: Final[EnvBox] = EnvBox(
    venvalid(
        {
            "API_PORT": int_(default=5560, validate=lambda i: MIN_PORT <= i <= MAX_PORT),
            "DB_FILE": str_(default="sober.db", validate=_is_non_empty),
            "DB_PATH": path_(default=Path("./db")),
            "DEBUG": bool_(default=False),
            "DISABLE_AUTH": bool_(default=False),
            "IPS": list_(default=[]),
            "JWT_KEY": str_(validate=_is_valid_secret),
            "MAIL_FROM": str_(default="admin@postfmly.com", validate=_is_non_empty),
            "MAIL_NAME": str_(default="Sober Tracker"),
            "MAILJET_PRIVATE": str_(validate=_is_non_empty),
            "MAILJET_PUBLIC": str_(validate=_is_non_empty),
            "NAME": str_(default=_pyproject.project.name, validate=_is_non_empty),
            "OTP_KEY": str_(validate=_is_valid_secret),
            "PRODUCTION": bool_(default=False),
            "VERSION": str_(default=_pyproject.project.version, validate=_is_non_empty),
        },
    ),
    frozen_box=True,
)

if env.DISABLE_AUTH and not env.DEBUG:
    _MSG: Final[str] = "DISABLE_AUTH cannot be enabled when DEBUG is False"

    raise RuntimeError(_MSG)

if __name__ == "__main__":
    from rich import print as show
    from rich.json import JSON
    from rich.panel import Panel

    out: Final[Box] = Box(env)
    out.DB_PATH = str(out.DB_PATH)
    for key in ("JWT_KEY", "MAILJET_PRIVATE", "MAILJET_PUBLIC", "OTP_KEY"):
        out[key] = "[REDACTED]"

    show(Panel(JSON(out.to_json()), title="[bold red]Current Environment[/]", expand=False))
