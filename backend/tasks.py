#!.venv/bin/python

# cSpell: ignore exitfirst

"""Tasks"""

from os import environ
from pathlib import Path
from subprocess import run  # nosec B404
from sys import argv
from typing import Annotated, Final

from rich.console import Console
from typer import Context, Exit, Option, Typer

_APP: Final[Typer] = Typer(
    add_completion=False,
    help="Tasks",
    no_args_is_help=True,
)

_CONSOLE: Final[Console] = Console()

_TEST_ENV = {
    **environ,
    "JWT_KEY": environ.get("JWT_KEY", "test-jwt-secret-key-for-ci-only-32chars"),
    "OTP_KEY": environ.get("OTP_KEY", "test-otp-secret-key-for-ci-only-32chars"),
    "MAILJET_PUBLIC": environ.get("MAILJET_PUBLIC", "test-mailjet-public-key"),
    "MAILJET_PRIVATE": environ.get("MAILJET_PRIVATE", "test-mailjet-private-key"),
}


def _run(
    cmd: list[str],
    *,
    env: dict[str, str] | None = None,
) -> None:
    """Task runner"""
    result = run(  # noqa: S603 # nosec B603
        cmd,
        env=env,
        check=False,
    )

    if result.returncode != 0:
        raise Exit(code=result.returncode)


@_APP.command("lint")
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


def cli_lint() -> None:
    """Lint entry"""
    _CONSOLE.clear()

    _APP(["lint", *argv[1:]])


def run_tests(
    *,
    quiet: bool = False,
    skip_coverage: bool = False,
    extra_args: list[str] | None = None,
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

    if extra_args:
        cmd.extend(extra_args)

    _run(cmd, env=_TEST_ENV)


@_APP.command(
    "test",
    context_settings={
        "allow_extra_args": True,
        "ignore_unknown_options": True,
    },
)
def _test(
    ctx: Context,
    *,
    quiet: Annotated[
        bool,
        Option(
            "--quiet",
            "-q",
            help="Hide coverage",
        ),
    ] = False,
    skip_coverage: Annotated[
        bool,
        Option(
            "--skip-coverage",
            "-s",
            help="Skip coverage",
        ),
    ] = False,
) -> None:
    """Run tests"""
    run_tests(
        quiet=quiet,
        skip_coverage=skip_coverage,
        extra_args=ctx.args,
    )


def cli_test() -> None:
    """Test entry"""
    _CONSOLE.clear()

    _APP(["test", *argv[1:]])


@_APP.command("build")
def _build() -> None:
    """Lint, test, and build Docker container"""
    _CONSOLE.print("\n🛠️  [yellow]Installing dependencies[/]… ", end="")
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

    _CONSOLE.print("🔍 [yellow]Linting[/]:\n")
    _lint()

    _CONSOLE.print("\n🧪 [yellow]Testing[/]:\n")
    run_tests()

    _CONSOLE.print("\n📦 [yellow]Building[/]:\n")
    _run([str(Path("./Dockerfile"))])

    _CONSOLE.print("\n✔️  [green]Done[/]!\n")


def cli_build() -> None:
    """Build entry"""
    _CONSOLE.clear()

    _APP(["build", *argv[1:]])


if __name__ == "__main__":
    _CONSOLE.clear()

    _APP()
