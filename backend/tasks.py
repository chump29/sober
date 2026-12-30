#!.venv/bin/python

"""Tasks"""

from enum import UNIQUE, StrEnum, verify
from functools import cache
from io import StringIO
from os import environ
from pathlib import Path
from re import DOTALL, compile as re_compile, split
from shutil import which
from sqlite3 import sqlite_version
from subprocess import CompletedProcess, run  # ruff: ignore[suspicious-subprocess-import]
from sys import argv, exit as sys_exit
from tomllib import loads as toml_loads
from typing import TYPE_CHECKING, Annotated, Final, NamedTuple, Self, TypeIs
from urllib.parse import quote

from coverage import Coverage
from pydantic import BaseModel, Field
from rich.console import Console
from typer import Argument, Exit, Option, Typer
from yaml import safe_load as yaml_load

if TYPE_CHECKING:
    from collections.abc import Sequence

_APP: Final = Typer(
    add_completion=False,
    help="Tasks",
    no_args_is_help=True,
)

_CONSOLE: Final = Console()

_TEST_ENV: Final = {
    **environ,
    "JWT_KEY": environ.get("JWT_KEY", "test-jwt-secret-key-for-ci-only-32chars"),
    "OTP_KEY": environ.get("OTP_KEY", "test-otp-secret-key-for-ci-only-32chars"),
    "MAILJET_PUBLIC": environ.get("MAILJET_PUBLIC", "test-mailjet-public-key-32-chars!!"),
    "MAILJET_PRIVATE": environ.get("MAILJET_PRIVATE", "test-mailjet-private-key-32-chars!"),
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


SkipClearOption = Annotated[
    bool,
    Option(help="Don't clear console"),
]

SkipTestsOption = Annotated[
    bool,
    Option(help="Skip tests"),
]

_HELP: Final = "--help"


def _call(cmd: str) -> None:
    """Call implementation"""
    raw_args = argv[1:]

    if _HELP in raw_args:
        _CONSOLE.clear()

    _APP(
        [cmd, *raw_args],
        prog_name="uv run",
    )


def _run_cmd(
    command: Sequence[str],
    *,
    capture_output: bool = False,
    env: dict[str, str] | None = None,
) -> CompletedProcess[str]:
    """Run command"""
    return run(  # ruff: ignore[subprocess-without-shell-equals-true]
        args=command,
        capture_output=capture_output,
        check=False,
        env=env,
        text=True,
    )


def _is_single_command(command: Sequence[str] | Sequence[Sequence[str]]) -> TypeIs[Sequence[str]]:
    """Is single command"""
    return bool(command) and isinstance(command[0], str)


def _run(
    command: Sequence[str] | Sequence[Sequence[str]],
    *,
    capture_output: bool = False,
    env: dict[str, str] | None = None,
) -> str:
    """Subprocess runner"""
    if not command:
        return ""

    commands = [command] if _is_single_command(command) else command

    results = []

    for cmd in commands:
        result = _run_cmd(
            cmd,
            capture_output=capture_output,
            env=env,
        )

        if result.returncode != 0:
            raise Exit(code=result.returncode)

        if result.stdout:
            results.append(result.stdout)

    return "".join(results)


# endregion Helpers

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


@_APP.command(
    "build",
    help="Build Docker container",
)
def _cmd_build(
    *,
    skip_tests: SkipTestsOption = False,
    skip_clear: SkipClearOption = False,
) -> None:
    """Build command"""
    _start(
        "build",
        skip_clear=skip_clear,
    )

    _build(skip_tests=skip_tests)


def cli_build() -> None:
    """Build entry"""
    _call("build")


# endregion Build

# region Docs


class _DependencyGroups(BaseModel):
    """[dependency-groups]"""

    dev: list[str]


class _ProjectDependencies(BaseModel):
    """[project.dependencies]"""

    dependencies: list[str]


class _PyProjectDependencies(BaseModel):
    """pyproject.toml sections"""

    project: _ProjectDependencies
    dependency_groups: Annotated[
        _DependencyGroups,
        Field(alias="dependency-groups"),
    ]

    @property
    def all_dependencies(self: Self) -> list[str]:
        """All dependencies"""
        return [*self.project.dependencies, *self.dependency_groups.dev]


@cache
def _get_deps() -> list[str]:
    """Get dependencies"""
    pyproject = toml_loads(Path("pyproject.toml").read_text())

    return _PyProjectDependencies.model_validate(pyproject).all_dependencies


_RE_SEMVER: Final = re_compile(r"(?P<version>\d+\.\d+\.\d+)")
_RE_BADGES: Final = re_compile(r"<!-- BADGES:START -->.*?<!-- BADGES:END -->", DOTALL)

_UNKNOWN: Final = "❓"


def _get_version(name: str) -> str:
    """Get version from string"""
    for dep in _get_deps():
        if split(r"[\[~><=!\s]", dep, maxsplit=1)[0] == name:
            if m := _RE_SEMVER.search(dep):
                return m.group("version")
            break

    return _UNKNOWN


def _get_docker_version() -> str:
    """Get Docker version"""
    return _run(
        [
            "docker",
            "version",
            "--format",
            "{{.Server.Version}}",
        ],
        capture_output=True,
    ).strip()


@cache
def _get_uv() -> str:
    """Get uv binary"""
    uv = which("uv")

    if uv is None:
        msg = "uv not found"

        raise FileNotFoundError(msg)

    return uv


def _get_python_version() -> str:
    """Get Python version"""
    return Path(".python-version").read_text().strip()


def _get_ruff_version() -> str:
    """Get Ruff version"""
    config_file = ".pre-commit-config.yaml"

    content = Path(config_file).read_text().strip()

    config = yaml_load(content) or {}

    ruff = "ruff-pre-commit"

    for repo in config.get("repos", []):
        if ruff in repo.get("repo", ""):
            return str(repo["rev"])[1:]

    msg = f"{config_file} not found"

    raise ValueError(msg)


def _get_ty_version() -> str:
    """Get ty version"""
    version = _run(
        [
            _get_uv(),
            "run",
            "ty",
            "--version",
        ],
        capture_output=True,
    )

    return m.group("version") if (m := _RE_SEMVER.search(version)) else _UNKNOWN


def _get_uv_version() -> str:
    """Get uv version"""
    version = _run(
        [
            _get_uv(),
            "self",
            "version",
        ],
        capture_output=True,
    )

    return m.group("version") if (m := _RE_SEMVER.search(version)) else _UNKNOWN


class _Package(NamedTuple):
    """Package data"""

    name: str
    version: str
    slug: str | None = None


def _get_packages() -> tuple[_Package, ...]:
    """Get packages"""
    return (
        _Package(name="Alembic", version=_get_version("alembic")),
        _Package(name="Docker", slug="docker", version=_get_docker_version()),
        _Package(name="FastAPI", slug="fastapi", version=_get_version("fastapi")),
        _Package(name="Pydantic", slug="pydantic", version=_get_version("pydantic")),
        _Package(name="Python", slug="python", version=_get_python_version()),
        _Package(name="Ruff", slug="ruff", version=_get_ruff_version()),
        _Package(name="SQLAlchemy", slug="sqlalchemy", version=_get_version("sqlalchemy")),
        _Package(name="SQLite", slug="sqlite", version=sqlite_version),
        _Package(name="ty", slug="ty", version=_get_ty_version()),
        _Package(name="uv", slug="uv", version=_get_uv_version()),
        _Package(name="Uvicorn", version=_get_version("uvicorn")),
    )


@verify(UNIQUE)
class _ColorType(StrEnum):
    """ColorType lookup"""

    ERROR = "critical"
    INFORMATIONAL = "informational"
    SUCCESS = "success"


def _get_badge(
    *,
    color: _ColorType = _ColorType.INFORMATIONAL,
    name: str,
    slug: str | None = None,
    value: str,
) -> str:
    """Build badge"""
    logo = f"&logo={slug}" if slug else ""

    return f"![{name}](https://img.shields.io/badge/{quote(name, safe='')}-{value}-{color}?style=plastic{logo})"


SPACE: Final = " &nbsp;\n"


def _docs(
    *,
    skip_tests: bool = False,
) -> None:
    """Build README.md"""
    _CONSOLE.print("📦 [yellow]Packages:[/]\n")

    packages = _get_packages()

    max_len = max(len(p.name) for p in packages)
    padding = 2
    for p in packages:
        _CONSOLE.print(f" [white]• {p.name.ljust(max_len + padding)}[/][cyan]{p.version}[/]")

    if skip_tests:
        _CONSOLE.print("\n⏭️  [yellow]Skipping tests[/]")
    else:
        _CONSOLE.print("\n🧪 [yellow]Running tests…[/]\n")

        _test(quiet=True)

    coverage = "0.00"
    cov = Coverage()
    if Path(cov.config.data_file).exists():
        cov.load()
        coverage = f"{cov.report(file=StringIO()):.2f}"

    threshold = 50
    is_above_threshold = float(coverage) > threshold

    _CONSOLE.print(
        f"\n☂️  [yellow]{'Previous ' if skip_tests else ''}Coverage:[/] "
        f"[{'green' if is_above_threshold else 'red'}]{coverage}%[/]"
    )

    _CONSOLE.print("\n🛠️  [yellow]Creating README.md…[/]\n")

    license_badge = "![License](https://img.shields.io/github/license/chump29/sober?style=plastic&color=blueviolet&label=License&logo=gplv3)"

    coverage_badge = _get_badge(
        color=_ColorType.SUCCESS if is_above_threshold else _ColorType.ERROR,
        name="Coverage",
        slug="pytest",
        value=f"{coverage}%25",
    )

    codeql_badge = "![CodeQL](https://github.com/chump29/sober/workflows/CodeQL/badge.svg)"

    cve_scan_badge = "![CVE Scan](https://img.shields.io/badge/CVE%20Scan-Pass-success?style=plastic&logo=owasp)"

    top_badges = SPACE.join([license_badge, coverage_badge, codeql_badge, cve_scan_badge])

    package_badges = SPACE.join(
        _get_badge(
            name=p.name,
            slug=p.slug,
            value=p.version,
        )
        for p in packages
    )

    badges = f"{top_badges}\n\n{package_badges}"

    readme_path = Path("README.md")

    start_tag = "<!-- BADGES:START -->"
    end_tag = "<!-- BADGES:END -->"

    readme = readme_path.read_text()

    final = _RE_BADGES.sub(lambda _: f"{start_tag}\n{badges}\n{end_tag}", readme).rstrip()

    readme_path.write_text(f"{final}\n")

    _CONSOLE.print("✔️  [bold green]Done![/]")


@_APP.command(
    "docs",
    help="Generate README.md",
)
def _cmd_docs(
    *,
    skip_tests: SkipTestsOption = False,
    skip_clear: SkipClearOption = False,
) -> None:
    """Docs command"""
    _start(
        "docs",
        skip_clear=skip_clear,
    )

    _docs(skip_tests=skip_tests)


def cli_docs() -> None:
    """Docs entry"""
    _call("docs")


# endregion Docs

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


@_APP.command(
    "lint",
    help="Run lint",
)
def _cmd_lint() -> None:
    """Lint command"""
    _start("lint")

    _lint()


def cli_lint() -> None:
    """Lint entry"""
    _call("lint")


# endregion Lint


# region SQL


def _sql(description: str) -> None:
    """Generate schema"""
    _run(
        [
            "uv",
            "run",
            "alembic",
            "revision",
            "--autogenerate",
            "-m",
            description,
        ]
    )


@_APP.command(
    "sql",
    help="Update DB schema",
)
def _cmd_sql(
    description: Annotated[
        str,
        Argument(help="Description"),
    ] = "Update schema",
) -> None:
    """SQL command"""
    _start("sql")

    _sql(description)


def cli_sql() -> None:
    """SQL entry"""
    _call("sql")


# endregion SQL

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
    elif not quiet:
        cmd.append("--cov-report=term-missing")

    _run(cmd, env=_TEST_ENV)


@_APP.command(
    "test",
    help="Run tests",
)
def _cmd_test(
    *,
    quiet: Annotated[
        bool,
        Option(help="Suppress coverage output"),
    ] = False,
    skip_coverage: Annotated[
        bool,
        Option(help="Skip coverage"),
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


# endregion Test

# region Update


def _update() -> None:
    """Run uv-bump"""
    _run(
        [
            [
                "uv",
                "lock",
                "--upgrade",
            ],
            [
                "uv",
                "sync",
            ],
            [
                "uv",
                "run",
                "uv-bump",
            ],
        ]
    )


@_APP.command(
    "update",
    help="Update dependencies",
)
def _cmd_update() -> None:
    """Update command"""
    _start("update")

    _update()


def cli_update() -> None:
    """Update entry"""
    _call("update")


# endregion Update

# region Tasks


def cli_tasks() -> None:
    """Tasks entry"""
    raw_args = argv[1:]

    if raw_args and raw_args != [_HELP]:
        _CONSOLE.print(
            f"[bold white on red] Error [/] [white]Unexpected argument(s):[/] [yellow]{' '.join(raw_args)}[/]"
        )

        sys_exit(2)

    _CONSOLE.clear()

    _APP(
        [_HELP],
        prog_name="uv run",
    )


# endregion Tasks

if __name__ == "__main__":
    if len(argv) == 1 or _HELP in argv[1:]:
        _CONSOLE.clear()

    _APP()
