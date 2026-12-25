#!.venv/bin/python

"""Handle environment variables"""

from pathlib import Path
from tomllib import loads as toml_loads
from typing import Annotated, Final, Self

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    PlainSerializer,
    SecretStr,
    StrictStr,
    StringConstraints,
    computed_field,
    model_validator,
)
from pydantic_extra_types.semantic_version import SemanticVersion
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_PORT: Final = 1024
MAX_PORT: Final = 65_535

MIN_LEN_SECRET: Final = 32

type _NonEmptyStr = Annotated[
    str,
    StringConstraints(
        min_length=1,
        strict=True,
        strip_whitespace=True,
    ),
]

type _SecretStr = Annotated[
    SecretStr,
    Field(min_length=MIN_LEN_SECRET),
    PlainSerializer(
        lambda _: "[REDACTED]",
        return_type=str,
        when_used="json",
    ),
]


class _Project(BaseModel):
    """pyproject.toml fields"""

    name: _NonEmptyStr
    version: SemanticVersion


_PROJECT: Final = _Project.model_validate(toml_loads(Path("pyproject.toml").read_text())["project"])


class _Env(BaseSettings):
    """Environment variables"""

    model_config = SettingsConfigDict(
        env_file=".env.local",
        env_file_encoding="utf-8",
        extra="ignore",
        frozen=True,
    )

    API_PORT: int = Field(
        default=5560,
        ge=MIN_PORT,
        le=MAX_PORT,
    )
    DB_FILE: _NonEmptyStr = "sober.db"
    DB_PATH: Path = Path("./db")
    DEBUG: bool = False
    DISABLE_AUTH: bool = False
    IPS: list[str] = Field(default_factory=list)
    JWT_KEY: _SecretStr
    MAIL_FROM: EmailStr = "admin@postfmly.com"
    MAIL_NAME: StrictStr = "Sober Tracker"
    MAILJET_PRIVATE: _SecretStr
    MAILJET_PUBLIC: _SecretStr
    OTP_KEY: _SecretStr
    PRODUCTION: bool = False

    @computed_field
    @property
    def NAME(self: Self) -> str:  # noqa: N802 # pylint: disable=invalid-name
        """Project name"""
        return _PROJECT.name

    @computed_field
    @property
    def VERSION(self: Self) -> str:  # noqa: N802 # pylint: disable=invalid-name
        """Project version"""
        return str(_PROJECT.version)

    @model_validator(mode="after")
    def _validate_disable_auth(self: Self) -> Self:
        """Validate DISABLE_AUTH"""
        if self.DISABLE_AUTH and not self.DEBUG:
            msg = "DISABLE_AUTH cannot be True if DEBUG is False"

            raise ValueError(msg)

        return self


env: Final = _Env()  # type: ignore[call-arg]

if __name__ == "__main__":
    from rich import print as show
    from rich.json import JSON
    from rich.panel import Panel

    fields = JSON.from_data(env.model_dump(mode="json"))
    fields.text.highlight_words(["[REDACTED]"], "red")

    show(
        Panel(
            fields,
            title="[bold yellow]Current Environment[/]",
            expand=False,
        )
    )
