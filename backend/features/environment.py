#!.venv/bin/python

"""Environment setup"""

from contextlib import ExitStack
from decimal import Decimal
from logging import CRITICAL, getLogger
from pathlib import Path
from typing import TYPE_CHECKING, Final
from unittest.mock import AsyncMock, patch

from fake import fake
from fastapi.testclient import TestClient

# pylint: disable=import-private-name
import api
from api import DB, ROUTER, CostType, StatsType, SubstanceDTO, User, _get_user, get_substances
from env import env

if TYPE_CHECKING:
    from behave.model import Feature
    from behave.runner import Context

for _logger_name in ("guard_core", "guard"):
    _logger = getLogger(_logger_name)
    _logger.setLevel(CRITICAL)
    _logger.handlers.clear()
    _logger.propagate = False


def get_new_substance() -> SubstanceDTO:
    """Return new SubstanceDTO"""
    show_cost: Final[bool] = fake.boolean()

    return SubstanceDTO(
        cost=(fake.decimal() if show_cost else Decimal()),
        costType=fake.enum_value(CostType),
        date=fake.date_time(),
        id=fake.integer(),
        name=fake.word(),
        showCoin=fake.boolean(),
        showCost=show_cost,
        showDecimals=fake.boolean(),
        showTime=fake.boolean(),
        statsType=fake.enum_value(StatsType),
    )


def before_all(context: Context) -> None:
    """Run before all features"""
    context.exit_stack = ExitStack()

    context.send_otp_mock = context.exit_stack.enter_context(
        patch.object(api, "_send_otp", new_callable=AsyncMock),
    )

    context.http_client = context.exit_stack.enter_context(
        TestClient(ROUTER, client=("127.0.0.1", 50000)),
    )


def before_feature(context: Context, _: Feature) -> None:
    """Run before features"""
    User.delete().execute()  # pylint: disable=no-value-for-parameter

    _get_user.cache_clear()
    get_substances.cache_clear()

    context.send_otp_mock.reset_mock()

    context.user_email = fake.email()
    context.user_name = fake.first_name()
    context.user_password = fake.password()


def after_all(context: Context) -> None:
    """Run after features"""
    if hasattr(context, "exit_stack"):
        context.exit_stack.close()

    if not DB.is_closed():
        DB.close()

    for filename in Path(env.DB_PATH).glob("sober.test.*"):
        filename.unlink(missing_ok=True)
