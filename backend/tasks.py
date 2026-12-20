#!.venv/bin/python

# cSpell: ignore exitfirst

"""Tasks"""

from os import environ
from pathlib import Path
from subprocess import run  # nosec B404
from sys import argv
from typing import Annotated

from rich.console import Console
from typer import Context, Exit, Option, Typer

app = Typer(
    add_completion=False,
    help="Tasks",
    no_args_is_help=True,
)

console = Console()

TEST_ENV = {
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
    result = run(cmd, env=env, check=False)  # noqa: S603 # nosec B603
    if result.returncode != 0:
        raise Exit(code=result.returncode)


@app.command()
def build() -> None:
    """Lint, test, and build Docker container"""
    console.clear()

    console.print("✨ [bold underline red]Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ BACKEND[/] ✨\n")  # noqa: RUF001

    console.print("🛠️  [yellow]Installing dependencies[/]… ", end="")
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
    console.print("[cyan]Complete[/]\n")

    console.print("🔍 [yellow]Linting[/]:\n")
    lint()

    console.print("\n🧪 [yellow]Testing[/]:\n")
    _run_tests(
        quiet=False,
        extra_args=[],
    )

    console.print("\n📦 [yellow]Building[/]:\n")
    _run([str(Path("./Dockerfile"))])

    console.print("\n✔️  [green]Done[/]!\n")


def cli_build() -> None:
    """Build entry"""
    app(["build"])


@app.command()
def lint() -> None:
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
    app(["lint"])


def _run_tests(
    *,
    quiet: bool,
    extra_args: list[str],
) -> None:
    """Run tests"""
    cmd = [
        "uv",
        "run",
        "pytest",
        "--exitfirst",
        "--quiet",
    ]

    if quiet:
        cmd.append("--cov-report=")
    else:
        cmd.extend(
            [
                "--cov-report=json",
                "--cov-report=term-missing",
            ]
        )

    cmd.extend(extra_args)

    _run(cmd, env=TEST_ENV)


@app.command(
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
            help="Skip coverage",
        ),
    ] = False,
) -> None:
    """Run tests"""
    _run_tests(
        quiet=quiet,
        extra_args=ctx.args,
    )


def cli_test() -> None:
    """Test entry"""
    app(["test", *argv[1:]])


if __name__ == "__main__":
    app()
