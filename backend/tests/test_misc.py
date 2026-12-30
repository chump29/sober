"""Tests for models, DTOs, and utility endpoints"""

# ruff: file-ignore[import-private-name]

from tomllib import loads as toml_loads
from typing import TYPE_CHECKING, Final
from unittest.mock import patch

import pytest
from anyio import Path as AsyncPath
from fastapi import HTTPException, status
from pydantic import SecretStr, ValidationError
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import create_async_engine
from whenever import Instant

import api
import db
from api import ROUTER, _bypass_jwt, _lifespan, get_version
from db import _quantize_decimal, _sqlite_begin, _sqlite_pragmas, get_db
from dto import StreakDTO, UpdateStreakData
from env import _Env, env
from tests.factories import (
    ForgotPasswordDataFactory,
    JWTResponseFactory,
    LoginDataFactory,
    OTPFactory,
    RegisterDataFactory,
    ResetPasswordDataFactory,
    StreakDTOFactory,
    StreakFactory,
    SubstanceDTOFactory,
    SubstanceFactory,
    UpdateStreakDataFactory,
    UpdateUserDataFactory,
    UserDTOFactory,
    UserFactory,
)
from tests.fake import fake

if TYPE_CHECKING:
    from pathlib import Path

    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession

_WAL_MODE: Final = "wal"


def test_stringify_dtos_and_models() -> None:
    """Verify all DTOs and DB models stringify cleanly and validate dates"""
    items: tuple[object, ...] = (
        ForgotPasswordDataFactory.build(),
        JWTResponseFactory.build(),
        LoginDataFactory.build(),
        OTPFactory.build(),
        RegisterDataFactory.build(),
        ResetPasswordDataFactory.build(),
        StreakDTOFactory.build(),
        StreakFactory.build(),
        SubstanceDTOFactory.build(),
        SubstanceFactory.build(),
        UpdateStreakDataFactory.build(),
        UpdateUserDataFactory.build(),
        UserDTOFactory.build(),
        UserFactory.build(),
    )

    for item in items:
        rendered = str(item)
        assert rendered
        assert repr(item) == rendered

    future_dt = Instant.now().add(hours=1).to_stdlib()
    past_dt = Instant.now().subtract(hours=5).to_stdlib()
    earlier_dt = Instant.now().subtract(hours=10).to_stdlib()

    with pytest.raises(ValidationError):
        UpdateStreakData(startDate=future_dt)

    with pytest.raises(ValidationError):
        StreakDTO(startDate=past_dt, endDate=earlier_dt)

    assert _quantize_decimal(None) is None


async def test_get_version(client: AsyncClient) -> None:
    """Verify /version returns pyproject version, uses configured port, and caches"""
    expected_port = 5560
    assert expected_port == env.API_PORT

    res = await client.get("/version")
    assert res.status_code == status.HTTP_200_OK

    pyproject = toml_loads(await AsyncPath("pyproject.toml").read_text())["project"]
    assert res.json() == pyproject["version"]

    cache = get_version.cache_info()
    assert cache.hits >= 1
    assert cache.misses == 1


async def test_get_favicon(client: AsyncClient) -> None:
    """Verify /favicon.ico returns 204 with empty body"""
    res = await client.get("/favicon.ico")
    assert res.status_code == status.HTTP_204_NO_CONTENT
    assert not res.content


async def test_lifespan_and_db_session(tmp_path: Path) -> None:
    """Verify FastAPI lifespan creates SQLite DB, applies pragmas, yields get_db, and checkpoints on shutdown"""
    test_db_path = tmp_path / "lifespan_test.db"
    test_engine = create_async_engine(
        f"sqlite+aiosqlite:///{test_db_path}",
        connect_args={"isolation_level": None, "timeout": 5.0},
    )

    event.listen(test_engine.sync_engine, "connect", _sqlite_pragmas)
    event.listen(test_engine.sync_engine, "begin", _sqlite_begin)

    test_session_maker = db.async_sessionmaker(
        bind=test_engine,
        class_=db.AsyncSession,
        expire_on_commit=False,
    )

    with (
        patch.object(api, "DB_PATH", test_db_path),
        patch.object(api, "ENGINE", test_engine),
        patch.object(db, "ENGINE", test_engine),
        patch.object(db, "ASYNC_SESSION_LOCAL", test_session_maker),
    ):
        async with _lifespan(ROUTER):
            assert await AsyncPath(test_db_path).exists()

            async for session in get_db():
                fk_enabled = await session.scalar(text("PRAGMA foreign_keys"))
                journal_mode = await session.scalar(text("PRAGMA journal_mode"))
                assert fk_enabled == 1
                assert str(journal_mode).lower() == _WAL_MODE

        assert await AsyncPath(test_db_path).exists()


async def test_bypass_jwt_dependency(db_session: AsyncSession) -> None:
    """Verify DISABLE_AUTH _bypass_jwt validates X-Email header and resolves users"""
    with pytest.raises(HTTPException) as missing_exc:
        await _bypass_jwt(db=db_session, x_email=None)
    assert missing_exc.value.status_code == status.HTTP_400_BAD_REQUEST

    with pytest.raises(HTTPException) as unknown_exc:
        await _bypass_jwt(db=db_session, x_email=fake.email())
    assert unknown_exc.value.status_code == status.HTTP_404_NOT_FOUND

    email = fake.email()
    user = await UserFactory.create_async(email=email.lower())

    resolved = await _bypass_jwt(db=db_session, x_email=f"  {email.upper()}  ")
    assert resolved.user == user.user_id


def test_env_disable_auth_requires_debug() -> None:
    """Verify _Env rejects DISABLE_AUTH=True when DEBUG=False"""
    with pytest.raises(ValidationError, match="DISABLE_AUTH cannot be True if DEBUG is False"):
        _Env(
            DEBUG=False,
            DISABLE_AUTH=True,
            JWT_KEY=SecretStr("x" * 32),
            MAILJET_PRIVATE=SecretStr("x" * 32),
            MAILJET_PUBLIC=SecretStr("x" * 32),
            OTP_KEY=SecretStr("x" * 32),
        )
