"""Pytest configuration and fixtures"""

from decimal import Decimal
from logging import CRITICAL, getLogger
from typing import TYPE_CHECKING, Final
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from api import _SUBSTANCES_CACHE, _SUBSTANCES_LOCK, ROUTER
from auth import _USER_CACHE, _USER_LOCK, verify_jwt
from db import _DBModel, _sqlite_begin, get_db
from dto import SubstanceDTO
from tests.fake import fake
from utils import CostType, StatsType

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator, Generator

    from sqlalchemy.engine.interfaces import DBAPIConnection
    from sqlalchemy.pool import ConnectionPoolEntry

for _logger_name in ("guard_core", "guard"):
    _logger = getLogger(_logger_name)
    _logger.setLevel(CRITICAL)
    _logger.handlers.clear()
    _logger.propagate = False


def make_substance_dto() -> SubstanceDTO:
    """Return randomized SubstanceDTO"""
    show_cost: Final[bool] = fake.boolean()

    return SubstanceDTO(
        cost=(fake.decimal() if show_cost else Decimal()),
        costType=fake.enum_value(CostType),
        id=fake.integer(),
        name=fake.word(),
        showCoin=fake.boolean(),
        showCost=show_cost,
        showDecimals=fake.boolean(),
        showTime=fake.boolean(),
        statsType=fake.enum_value(StatsType),
    )


def auth_headers(token: str) -> dict[str, str]:
    """Return Bearer authorization headers"""
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def anyio_backend() -> str:
    """Use asyncio backend for anyio tests"""
    return "asyncio"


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


@pytest.fixture(name="db_session")
async def _db_session() -> AsyncGenerator[AsyncSession]:
    """Create isolated in-memory async SQLite session per test"""
    engine: Final[AsyncEngine] = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"isolation_level": None},
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _pragmas(dbapi_connection: DBAPIConnection, connection_record: ConnectionPoolEntry) -> None:
        del connection_record
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()

    event.listen(engine.sync_engine, "begin", _sqlite_begin)

    async with engine.begin() as conn:
        await conn.run_sync(_DBModel.metadata.create_all)

    session_factory: Final[async_sessionmaker[AsyncSession]] = async_sessionmaker(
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
