#!.venv/bin/python

"""Tasks"""

from enum import UNIQUE, StrEnum, verify
from functools import cache
from json import loads as json_loads
from os import environ
from pathlib import Path
from re import Pattern, compile as re_compile, search, split
from shutil import which
from sqlite3 import sqlite_version
from subprocess import run  # nosec B404
from sys import argv, exit as sys_exit
from typing import Annotated, Final
from urllib.parse import quote

from box import Box, BoxList
from loadfig import pyproject as load_pyproject
from rich.console import Console
from typer import Exit, Option, Typer

_APP: Final[Typer] = Typer(add_completion=False, help="Tasks", no_args_is_help=True)

_CONSOLE: Final[Console] = Console()

_TEST_ENV = {
    **environ,
    "JWT_KEY": environ.get("JWT_KEY", "test-jwt-secret-key-for-ci-only-32chars"),
    "OTP_KEY": environ.get("OTP_KEY", "test-otp-secret-key-for-ci-only-32chars"),
    "MAILJET_PUBLIC": environ.get("MAILJET_PUBLIC", "test-mailjet-public-key"),
    "MAILJET_PRIVATE": environ.get("MAILJET_PRIVATE", "test-mailjet-private-key"),
}

# region Helpers


def _start(
    cmd: str,
    *,
    skip_clear: bool = False,
) -> None:
    """Clear console and print title"""
    if not skip_clear:
        _CONSOLE.clear()

    _CONSOLE.print(f"\n✨ [underline bold red]BACKEND {cmd.upper()}[/]\n")


_SKIP_CLEAR: Final[str] = "--skip-clear"

SkipClearOption = Annotated[
    bool,
    Option(
        _SKIP_CLEAR,
        help="Don't clear console",
    ),
]

_SKIP_TESTS: Final[str] = "--skip-tests"

SkipTestsOption = Annotated[
    bool,
    Option(
        _SKIP_TESTS,
        help="Skip tests",
    ),
]

_HELP: Final[str] = "--help"


def _call(cmd: str) -> None:
    """Call implementation"""
    raw_args: Final[list[str]] = argv[1:]

    if _HELP in raw_args:
        _CONSOLE.clear()

    _APP(
        [cmd, *raw_args],
        prog_name="uv run",
    )


def _run(
    cmd: list[str],
    *,
    capture_output: bool = False,
    env: dict[str, str] | None = None,
) -> str:
    """Subprocess runner"""
    result = run(  # noqa: S603 # nosec B603
        args=cmd,
        capture_output=capture_output,
        check=False,
        env=env,
        text=True,
    )

    if result.returncode != 0:
        raise Exit(code=result.returncode)

    return result.stdout or ""


# endregion

# region Lint


def _lint() -> None:
    """Lint files"""
    _run(
        [
            "uv",
            "run",
            "pre-commit",
            "run",
            "--all-files",
        ]
    )


@_APP.command("lint")
def _cmd_lint() -> None:
    """Lint command"""
    _start("lint")

    _lint()


def cli_lint() -> None:
    """Lint entry"""
    _call("lint")


# endregion

# region Test


def _test(
    *,
    quiet: bool = False,
    skip_coverage: bool = False,
) -> None:
    """Run tests"""
    cmd = [
        "uv",
        "run",
        "pytest",
        "--exitfirst",
        "--quiet",
    ]

    if skip_coverage:
        cmd.append("--no-cov")
    else:
        cmd.append("--cov-report=json")

        if not quiet:
            cmd.append("--cov-report=term-missing")

    _run(cmd, env=_TEST_ENV)


@_APP.command("test")
def _cmd_test(
    *,
    quiet: Annotated[
        bool,
        Option(
            "--quiet",
            help="Suppress coverage output",
        ),
    ] = False,
    skip_coverage: Annotated[
        bool,
        Option(
            "--skip-coverage",
            help="Skip coverage",
        ),
    ] = False,
) -> None:
    """Test command"""
    _start("test")

    _test(
        quiet=quiet,
        skip_coverage=skip_coverage,
    )


def cli_test() -> None:
    """Test entry"""
    _call("test")


# endregion

# region Build


def _build(
    *,
    skip_tests: bool = False,
) -> None:
    """Lint, test, and build Docker container"""
    _CONSOLE.print("🛠️  [yellow]Installing dependencies[/]… ", end="")
    _run(
        [
            "uv",
            "sync",
            "--frozen",
            "--extra",
            "dev",
            "--quiet",
        ]
    )
    _CONSOLE.print("[cyan]Complete[/]\n")

    _CONSOLE.print("🔍 [yellow]Linting…[/]\n")
    _lint()

    if skip_tests:
        _CONSOLE.print("\n⏭️  [yellow]Skipping tests[/]")
    else:
        _CONSOLE.print("\n🧪 [yellow]Testing…[/]\n")
        _test(skip_coverage=True)

    _CONSOLE.print("\n📦 [yellow]Building…[/]\n")
    _run([str(Path("Dockerfile").resolve())])

    _CONSOLE.print("\n✔️  [bold green]Done![/]")


@_APP.command("build")
def _cmd_build(
    *,
    skip_tests: SkipTestsOption = False,
    skip_clear: SkipClearOption = False,
) -> None:
    """Build command"""
    _start("build", skip_clear=skip_clear)

    _build(skip_tests=skip_tests)


def cli_build() -> None:
    """Build entry"""
    _call("build")


# endregion

# region Docs

_COVERAGE_FILE: Final[str] = "tests/coverage/coverage.json"

_FASTAPI_PORT: Final[int] = 5560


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


def _docs(
    *,
    skip_tests: bool = False,
) -> None:
    """Build README.md"""
    _CONSOLE.print("📦 [yellow]Packages:[/]\n")

    packages: list[_PackageBox] = _get_packages()

    max_len: Final[int] = max(len(p.name) for p in packages)
    padding: Final[int] = 2
    for p in packages:
        _CONSOLE.print(f" [white]• {p.name.ljust(max_len + padding)}[/][cyan]{p.version}[/]")

    if skip_tests:
        _CONSOLE.print("\n⏭️  [yellow]Skipping tests[/]")
    else:
        _CONSOLE.print("\n🧪 [yellow]Running tests…[/]\n")

        _test(quiet=True)

    coverage: str = "0.00"
    coverage_file: Final[Path] = Path(_COVERAGE_FILE)
    if coverage_file.exists():
        data: Final[_CoverageBox] = _CoverageBox(
            json_loads(coverage_file.read_text()),
            frozen_box=True,
        )
        coverage = f"{data.totals.percent_covered:.2f}"

    threshold: Final[float] = 50
    _CONSOLE.print(
        f"\n☂️  [yellow]{'Previous ' if skip_tests else ''}Coverage:[/] "
        f"[{'green' if float(coverage) > threshold else 'red'}]{coverage}%[/]"
    )

    _CONSOLE.print("\n🛠️  [yellow]Creating README.md…[/]\n")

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

### API Documentation<sup>1</sup>

|  📄 UI  |  🌐 URL  |
| :-----: | :------: |
| Swagger | `/docs`  |

###### <sup>1</sup> Only available when `PRODUCTION=false`
"""

    Path("README.md").write_text(f"{md}\n")

    _CONSOLE.print("✔️  [bold green]Done![/]")


@_APP.command("docs")
def _cmd_docs(
    *,
    skip_tests: SkipTestsOption = False,
    skip_clear: SkipClearOption = False,
) -> None:
    """Docs command"""
    _start("docs", skip_clear=skip_clear)

    _docs(skip_tests=skip_tests)


def cli_docs() -> None:
    """Docs entry"""
    _call("docs")


# endregion

# region Tasks


def cli_tasks() -> None:
    """Tasks entry"""
    raw_args: Final[list[str]] = argv[1:]

    if raw_args and raw_args != [_HELP]:
        _CONSOLE.print(
            f"[bold white on red] Error [/] [white]Unexpected argument(s):[/] [yellow]{' '.join(raw_args)}[/]"
        )

        sys_exit(2)

    _CONSOLE.clear()

    _APP(
        [_HELP],
        prog_name="uv run tasks",
    )


# endregion

if __name__ == "__main__":
    if len(argv) == 1 or _HELP in argv[1:]:
        _CONSOLE.clear()

    _APP()
