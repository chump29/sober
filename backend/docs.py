#!.venv/bin/python

"""Build README.md"""

from enum import UNIQUE, StrEnum, verify
from functools import cache
from json import loads as json_loads
from pathlib import Path
from re import Pattern, compile as re_compile, search, split
from shutil import which
from sqlite3 import sqlite_version
from subprocess import run  # nosec B404
from sys import argv
from typing import Annotated, Final
from urllib.parse import quote

from box import Box, BoxList
from loadfig import pyproject as load_pyproject
from rich.console import Console
from typer import Exit, Option, Typer

from tasks import run_tests

_COVERAGE_FILE: Final[str] = "tests/coverage/coverage.json"

_FASTAPI_PORT: Final[int] = 5560

_APP: Final[Typer] = Typer(
    add_completion=False,
    help="Docs",
    no_args_is_help=True,
)

_CONSOLE: Final[Console] = Console()


class _PyProjectOptionalDependenciesBox(Box):
    """Typed box for [project.optional-dependencies]"""

    dev: list[str]


class _PyProjectProjectBox(Box):
    """Typed box for [project]"""

    dependencies: list[str]
    optional_dependencies: _PyProjectOptionalDependenciesBox


class _PyProjectBox(Box):
    """Typed box for pyproject.toml"""

    project: _PyProjectProjectBox


@cache
def _get_deps() -> list[str]:
    """Get combined dependencies"""
    pyproject: Final[_PyProjectBox] = _PyProjectBox(load_pyproject(), frozen_box=True)

    return [
        *pyproject.project.dependencies,
        *pyproject.project.optional_dependencies.dev,
    ]


_RE_SEMVER: Final[Pattern[str]] = re_compile(r"(?:~=|>=)\s*(?P<version>\d+\.\d+\.\d+)")

_UNKNOWN: Final[str] = "❓"


def _get_version(name: str) -> str:
    """Get version from string"""
    for dep in _get_deps():
        if split(r"[\[~><=!\s]", dep, maxsplit=1)[0] == name:
            if m := _RE_SEMVER.search(dep):
                return m.group("version")
            break
    return _UNKNOWN


@cache
def _get_uv() -> str:
    """Get uv binary"""
    uv: Final[str | None] = which("uv")

    if uv is None:
        msg: Final[str] = "uv not found"

        raise FileNotFoundError(msg)

    return uv


def _run(
    cmd: list[str],
    *,
    capture_output: bool = False,
) -> str:
    """Subprocess runner"""
    result = run(  # noqa: S603 # nosec B603
        args=cmd,
        capture_output=capture_output,
        check=False,
        text=True,
    )

    if result.returncode != 0:
        raise Exit(code=result.returncode)

    return result.stdout or ""


def _get_uv_version() -> str:
    """Get uv version"""
    uv_raw: Final[str] = _run(
        [
            _get_uv(),
            "self",
            "version",
        ],
        capture_output=True,
    )

    return m.group(0) if (m := search(r"\d+\.\d+\.\d+", uv_raw)) else _UNKNOWN


class _PackageBox(Box):
    """Typed box for packages"""

    name: str
    slug: str
    version: str


def _get_packages() -> list[_PackageBox]:
    """Get packages"""
    return BoxList(
        [
            {"name": "FastAPI", "slug": "fastapi", "version": _get_version("fastapi")},
            {"name": "Pydantic", "slug": "pydantic", "version": _get_version("pydantic")},
            {"name": "Pytest", "slug": "pytest", "version": _get_version("pytest")},
            {"name": "SQLAlchemy", "slug": "sqlalchemy", "version": _get_version("sqlalchemy")},
            {"name": "SQLite", "slug": "sqlite", "version": sqlite_version},
            {"name": "ty", "slug": "ty", "version": _get_version("ty")},
            {"name": "Typer", "slug": "typer", "version": _get_version("typer")},
            {"name": "uv", "slug": "uv", "version": _get_uv_version()},
        ],
        box_class=_PackageBox,
        frozen_box=True,
    )


@verify(UNIQUE)
class _ColorType(StrEnum):
    """ColorType lookup"""

    INFORMATIONAL = "informational"
    SUCCESS = "success"


def _get_badge(name: str, value: str, slug: str | None = "", color: _ColorType = _ColorType.INFORMATIONAL) -> str:
    """Build badge"""
    return f"![{name}](https://img.shields.io/badge/{quote(name, safe='')}-{value}-{color}?style=plastic&logo={slug})"


class _CoverageTotalBox(Box):
    """Typed box for totals"""

    percent_covered: float


class _CoverageBox(Box):
    """Typed box for coverage.json"""

    totals: _CoverageTotalBox


@_APP.command(
    name="docs",
    context_settings={
        "allow_extra_args": False,
        "ignore_unknown_options": True,
    },
)
def _docs(
    *,
    skip_tests: Annotated[
        bool,
        Option(
            "--skip-tests",
            "-s",
            help="Skip tests",
        ),
    ] = False,
) -> None:
    """Build README.md"""
    packages: list[_PackageBox] = _get_packages()

    _CONSOLE.print("\n✨ BACKEND DOCS ✨")

    _CONSOLE.print("\n📦 Packages:\n")

    max_len: Final[int] = max(len(p.name) for p in packages)
    for p in packages:
        _CONSOLE.print(f" • {p.name.ljust(max_len + 2)}{p.version}")

    if skip_tests:
        _CONSOLE.print("\n⏭️  Skipping tests…")
    else:
        _CONSOLE.print("\n🧪 Running tests…\n")

        run_tests(quiet=True)

    coverage: str = "0"
    coverage_file: Final[Path] = Path(_COVERAGE_FILE)
    if coverage_file.exists():
        data: Final[_CoverageBox] = _CoverageBox(
            json_loads(coverage_file.read_text()),
            frozen_box=True,
        )
        coverage = f"{data.totals.percent_covered:.2f}"

    _CONSOLE.print(f"\n☂️  {'Previous ' if skip_tests else ''}Coverage: {coverage}%")

    _CONSOLE.print("\n🛠️  Creating README.md…\n")

    package_badges: Final[str] = " &nbsp;\n".join(
        _get_badge(
            name=p.name,
            value=p.version,
            slug=p.slug,
        )
        for p in packages
    )

    coverage_badge: Final[str] = _get_badge(
        color=_ColorType.SUCCESS,
        name="Coverage",
        slug="v8",
        value=f"{coverage}%25",
    )

    name: Final[str] = "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ"  # noqa: RUF001

    md: Final[str] = f"""# ![{name} (Backend)](../frontend/public/sober.png)

### Sobriety tracker <sup>_(Backend)_</sup>

---

{package_badges}

{coverage_badge}

---

### 🏗️ Architecture

#### API Structure:

```mermaid
flowchart LR
api["`/api`"]
port@{{shape: brace, label: "&nbsp; FastAPI exposes port {_FASTAPI_PORT}"}}
substances[["`/substances`"]]
add[["`/add`"]]
delete[["`/delete/*{{substance_id}}*`"]]
reset_substance[["`/reset/*{{substance_id}}*`"]]
update_substance[["`/update/*{{substance_id}}*`"]]
update_substance_streak[["`/streak`"]]
auth["`/auth`"]
forgot[["`/forgot`"]]
login[["`/login`"]]
register[["`/register`"]]
reset_auth[["`/reset`"]]
user[["`/user`"]]
evict[["`/evict`"]]
update_user[["`/update`"]]
version[["`/version`"]]
api-->substances
substances-->add
substances-->delete
substances-->reset_substance
substances-->update_substance
update_substance-->update_substance_streak
api-->auth
auth-->forgot
auth-->login
auth-->register
auth-->reset_auth
api-->user
user-->evict
user-->update_user
```

---

### API Documentation

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |
|  ReDoc  | `/redoc` |
"""

    Path("README.md").write_text(md)

    _CONSOLE.print("✔️  Done!\n")


# * NOTE: need a second endpoint for help to work when using ./docs.py
@_APP.callback()
def _nop() -> None:
    """NOP"""


def cli_docs() -> None:
    """Docs entry"""
    _CONSOLE.clear()

    _APP(["docs", *argv[1:]])


def cli_docs_notest() -> None:
    """Docs entry (skip tests)"""
    _CONSOLE.clear()

    _APP(["docs", "--skip-tests", *argv[1:]])


if __name__ == "__main__":
    _CONSOLE.clear()

    _APP()
