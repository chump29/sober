"""Pytest configuration and fixtures"""

from logging import CRITICAL, getLogger
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from api import _SUBSTANCES_CACHE, _SUBSTANCES_LOCK, ROUTER
from auth import _USER_CACHE, _USER_LOCK, verify_jwt
from db import _DBModel, _sqlite_begin, get_db
from tests.factories import OTPFactory, StreakFactory, SubstanceFactory, UserFactory
from utils import AUTH_SCHEME

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator, Generator

    from sqlalchemy.engine.interfaces import DBAPIConnection
    from sqlalchemy.pool import ConnectionPoolEntry

for _logger_name in ("guard_core", "guard"):
    _logger = getLogger(_logger_name)
    _logger.setLevel(CRITICAL)
    _logger.handlers.clear()
    _logger.propagate = False


def auth_headers(token: str) -> dict[str, str]:
    """Return Bearer authorization headers"""
    return {"Authorization": f"{AUTH_SCHEME} {token}"}


@pytest.fixture(autouse=True)
def clear_caches() -> None:
    """Clear in-memory user and substance caches before each test"""
    with _USER_LOCK:
        _USER_CACHE.clear()
    with _SUBSTANCES_LOCK:
        _SUBSTANCES_CACHE.clear()


@pytest.fixture
def smtp_mock() -> Generator[AsyncMock]:
    """Mock async SMTP send function"""
    with patch("auth.send", new_callable=AsyncMock) as mock:
        yield mock


@pytest.fixture(autouse=True)
def _bind_db_factories(db_session: AsyncSession) -> None:
    """Bind SQLAlchemy factories to the active test session"""
    for factory in (UserFactory, OTPFactory, SubstanceFactory, StreakFactory):
        factory.__async_session__ = db_session


@pytest.fixture(name="db_session")
async def _db_session() -> AsyncGenerator[AsyncSession]:
    """Create isolated in-memory async SQLite session per test"""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"isolation_level": None},
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _pragmas(dbapi_connection: DBAPIConnection, connection_record: ConnectionPoolEntry) -> None:
        del connection_record  # unused

        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()

    event.listen(engine.sync_engine, "begin", _sqlite_begin)

    async with engine.begin() as conn:
        await conn.run_sync(_DBModel.metadata.create_all)

    session_factory = async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async with session_factory() as session:
        yield session

    await engine.dispose()


@pytest.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient]:
    """Provide AsyncClient wired to in-memory test DB"""
    ROUTER.dependency_overrides.pop(verify_jwt, None)

    async def _override_get_db() -> AsyncGenerator[AsyncSession]:
        yield db_session

    ROUTER.dependency_overrides[get_db] = _override_get_db

    async with AsyncClient(
        transport=ASGITransport(app=ROUTER, client=("127.0.0.1", 50000)),
        base_url="http://test",
    ) as ac:
        yield ac

    ROUTER.dependency_overrides.clear()
