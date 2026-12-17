#!.venv/bin/python

"""Handle environment variables"""

from pathlib import Path
from typing import Final

from box import Box
from loadfig import pyproject as load_pyproject
from venvalid import bool_, int_, list_, path_, str_, venvalid
from venvalid.dotenv import load_env_file

load_env_file(".env.local", override=True)

pyproject: Final[Box] = Box(load_pyproject(), frozen_box=True)

MIN_PORT: Final[int] = 1024
MAX_PORT: Final[int] = 65_535


class EnvBox(Box):
    """Typed box"""

    API_PORT: int
    DB_FILE: str
    DB_PATH: Path
    DEBUG: bool
    DISABLE_AUTH: bool
    JWT_KEY: str
    MAIL_FROM: str
    MAIL_NAME: str
    MAILJET_PRIVATE: str
    MAILJET_PUBLIC: str
    NAME: str
    OTP_KEY: str
    IPS: tuple[str, ...] | None
    VERSION: str


def _is_non_empty(value: str) -> bool:
    """Strip whitespace before checking truthiness"""
    return bool(value.strip())


env: Final[EnvBox] = EnvBox(
    venvalid(
        {
            "API_PORT": int_(default=5560, validate=lambda i: MIN_PORT <= i <= MAX_PORT),
            "DB_FILE": str_(default="sober.db", validate=_is_non_empty),
            "DB_PATH": path_(default=Path("./db")),
            "DEBUG": bool_(default=False),
            "DISABLE_AUTH": bool_(default=False),
            "JWT_KEY": str_(validate=_is_non_empty),
            "MAIL_FROM": str_(default="admin@postfmly.com", validate=_is_non_empty),
            "MAIL_NAME": str_(default="Sober Tracker"),
            "MAILJET_PRIVATE": str_(validate=_is_non_empty),
            "MAILJET_PUBLIC": str_(validate=_is_non_empty),
            "NAME": str_(default=pyproject.project.name, validate=_is_non_empty),
            "OTP_KEY": str_(validate=_is_non_empty),
            "IPS": list_(default=[]),
            "VERSION": str_(default=pyproject.project.version, validate=_is_non_empty),
        },
    ),
    frozen_box=True,
)

if __name__ == "__main__":
    from rich import print as show
    from rich.json import JSON
    from rich.panel import Panel

    out: Final[Box] = Box(env, frozen_box=False)
    out.DB_PATH = str(out.DB_PATH)
    for key in ("JWT_KEY", "MAILJET_PRIVATE", "MAILJET_PUBLIC", "OTP_KEY"):
        out[key] = "[REDACTED]"

    show(Panel(JSON(out.to_json()), title="[bold red]Current Environment[/bold red]", expand=False))
