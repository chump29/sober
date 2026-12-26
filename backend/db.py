# pylint: disable=no-self-use,too-many-ancestors,unsubscriptable-object

"""Database"""

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Final, Self, final
from uuid import uuid4

# pylint: disable=wrong-import-order
from alembic import command  # isort: skip
from alembic.config import Config as AlembicConfig
from sqlalchemy import ForeignKey, Index, Numeric, String, Text, TypeDecorator, event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# pylint: enable=wrong-import-order
from env import env
from utils import (
    LEN_UUID,
    MAX_LEN_EMAIL,
    MAX_LEN_PASSWORD,
    MAX_LEN_STR,
    AvatarType,
    CostType,
    StatsType,
    format_datetime,
    get_datetime_now,
    shorten,
)

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator

    from sqlalchemy.engine import Connection, Dialect
    from sqlalchemy.engine.interfaces import DBAPIConnection
    from sqlalchemy.pool import ConnectionPoolEntry

# region Init

DB_DIR: Final = env.DB_PATH.resolve()

DB_PATH: Final = (DB_DIR / env.DB_FILE).resolve()

if not DB_PATH.is_relative_to(DB_DIR):  # pragma: no cover
    _MSG: Final = "Invalid DB path"

    raise ValueError(_MSG)

DATABASE_URL: Final = f"sqlite+aiosqlite:///{DB_PATH}"

ENGINE: Final = create_async_engine(
    DATABASE_URL,
    connect_args={
        "isolation_level": None,
        "timeout": 5.0,
    },
)

ASYNC_SESSION_LOCAL: Final = async_sessionmaker(
    bind=ENGINE,
    class_=AsyncSession,
    expire_on_commit=False,
)


@event.listens_for(ENGINE.sync_engine, "connect")
def _sqlite_pragmas(
    dbapi_connection: DBAPIConnection,
    connection_record: ConnectionPoolEntry,
) -> None:
    """SQLite pragmas"""
    del connection_record  # unused

    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA busy_timeout = 5000")
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.execute("PRAGMA journal_mode = WAL")
    cursor.execute("PRAGMA synchronous = NORMAL")
    cursor.close()


@event.listens_for(ENGINE.sync_engine, "begin")
def _sqlite_begin(conn: Connection) -> None:
    """Use BEGIN IMMEDIATE"""
    conn.exec_driver_sql("BEGIN IMMEDIATE")


async def get_db() -> AsyncGenerator[AsyncSession]:
    """Database session"""
    async with ASYNC_SESSION_LOCAL() as session:
        yield session


def _upgrade_head(connection: Connection) -> None:
    """Upgrade database to head revision"""
    alembic_cfg = AlembicConfig("alembic.ini")
    alembic_cfg.attributes["connection"] = connection
    command.upgrade(alembic_cfg, "head")


async def run_migrations() -> None:
    """Apply pending Alembic migrations"""
    async with ENGINE.begin() as conn:
        await conn.run_sync(_upgrade_head)


# endregion Init

# region Custom Types


def _quantize_decimal(value: Decimal | float | str | None) -> Decimal | None:
    """Quantize numeric value to two decimals"""
    if value is None:
        return None

    dec = value if isinstance(value, Decimal) else Decimal(str(value))

    return dec.quantize(Decimal("0.01"))  # ROUND_HALF_EVEN


@final
class _ISODateTime(TypeDecorator[datetime]):
    """ISO 8601 date/time"""

    impl = Text
    cache_ok = True

    def process_bind_param(
        self: Self,
        value: datetime | None,
        dialect: Dialect,
    ) -> str | None:
        """Convert datetime to ISO"""
        del self, dialect  # unused

        return value.isoformat() if value is not None else None

    def process_literal_param(
        self: Self,
        value: datetime | None,
        dialect: Dialect,
    ) -> str:  # pragma: no cover
        """Convert literal datetime to SQL string"""
        del self, dialect  # unused

        return f"'{value.isoformat()}'" if value is not None else "NULL"

    def process_result_value(
        self: Self,
        value: str | None,
        dialect: Dialect,
    ) -> datetime | None:
        """Convert ISO to datetime"""
        del self, dialect  # unused

        return datetime.fromisoformat(value) if value is not None else None


@final
class _DecimalTwoPlaces(TypeDecorator[Decimal]):
    """Convert to Decimal instead of str"""

    impl = Numeric(
        precision=10,
        scale=2,
        asdecimal=True,
    )
    cache_ok = True

    def process_bind_param(
        self: Self,
        value: Decimal | float | str | None,
        dialect: Dialect,
    ) -> Decimal | None:
        """Quantize value during save"""
        del self, dialect  # unused

        return _quantize_decimal(value)

    def process_literal_param(
        self: Self,
        value: Decimal | float | str | None,
        dialect: Dialect,
    ) -> str:  # pragma: no cover
        """Convert literal decimal to SQL string"""
        del self, dialect  # unused

        quantized = _quantize_decimal(value)

        return str(quantized) if quantized is not None else "NULL"

    def process_result_value(
        self: Self,
        value: Decimal | float | str | None,
        dialect: Dialect,
    ) -> Decimal | None:
        """Quantize value on get"""
        del self, dialect  # unused

        return _quantize_decimal(value)


# endregion Custom Types


# region Base Models


class _DBModel(DeclarativeBase):
    """Base database model"""

    def __repr__(self: Self) -> str:
        """Show data as string representation"""
        return str(self)


class _TimestampDBModel(_DBModel):
    """Base database model with timestamps"""

    __abstract__ = True

    created_at: Mapped[datetime] = mapped_column(
        _ISODateTime,
        default=get_datetime_now,
    )
    updated_at: Mapped[datetime] = mapped_column(
        _ISODateTime,
        default=get_datetime_now,
        onupdate=get_datetime_now,
    )


# endregion Base Models

# region Models


# ^ OOO
@final
class User(_TimestampDBModel):
    """User database model"""

    __tablename__ = "user"

    avatar_seed: Mapped[str | None] = mapped_column(
        String(LEN_UUID),
        nullable=True,
    )
    avatar_type: Mapped[int] = mapped_column(default=AvatarType.GLASS.value)
    email: Mapped[str] = mapped_column(
        String(MAX_LEN_EMAIL),
        unique=True,
    )
    id: Mapped[int] = mapped_column(
        autoincrement=True,
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(String(MAX_LEN_STR))
    password: Mapped[str] = mapped_column(String(MAX_LEN_PASSWORD))
    seen_at: Mapped[datetime] = mapped_column(
        _ISODateTime,
        default=get_datetime_now,
    )
    user_id: Mapped[str] = mapped_column(
        String(LEN_UUID),
        default=lambda: uuid4().hex,
        unique=True,
    )

    otp: Mapped[OTP | None] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        uselist=False,
    )

    substances: Mapped[list[Substance]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )

    def __str__(self: Self) -> str:
        """Show User data as string"""
        return (
            f"name={self.name}, email={self.email}, user_id={shorten(self.user_id)}, "
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"seen_at={format_datetime(self.seen_at)}, avatar_seed={self.avatar_seed}, "
            f"avatar_type={AvatarType(self.avatar_type)}"
        )


@final
class OTP(_DBModel):
    """OTP database model"""

    __tablename__ = "otp"

    attempts: Mapped[int] = mapped_column(default=0)
    expires: Mapped[datetime] = mapped_column(_ISODateTime)
    hash: Mapped[str] = mapped_column(String(MAX_LEN_STR))
    id: Mapped[int] = mapped_column(
        autoincrement=True,
        primary_key=True,
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("user.user_id", ondelete="CASCADE"),
        unique=True,
    )

    user: Mapped[User] = relationship(back_populates="otp")

    def __str__(self: Self) -> str:
        """Show OTP data as string"""
        return (
            f"attempts={self.attempts}, hash={shorten(self.hash)}, "
            f"expires={format_datetime(self.expires)}, user={shorten(self.user_id)}"
        )


# ^ OOO
@final
class Substance(_TimestampDBModel):
    """Substance database model"""

    __tablename__ = "substance"

    __table_args__ = (
        Index(
            "substance_user_id_name",
            "user_id",
            "name",
            unique=True,
        ),
    )

    cost: Mapped[Decimal] = mapped_column(
        _DecimalTwoPlaces,
        default=lambda: Decimal("0.00"),
    )
    cost_type: Mapped[int] = mapped_column(default=CostType.DAY.value)
    id: Mapped[int] = mapped_column(
        autoincrement=True,
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(String(MAX_LEN_STR))
    show_coin: Mapped[bool] = mapped_column(default=False)
    show_cost: Mapped[bool] = mapped_column(default=False)
    show_decimals: Mapped[bool] = mapped_column(default=True)
    show_time: Mapped[bool] = mapped_column(default=True)
    stats_type: Mapped[int] = mapped_column(default=StatsType.NONE.value)
    user_id: Mapped[str] = mapped_column(ForeignKey("user.user_id", ondelete="CASCADE"))

    user: Mapped[User] = relationship(
        back_populates="substances",
    )

    streaks: Mapped[list[Streak]] = relationship(
        back_populates="substance",
        cascade="all, delete-orphan",
    )

    def __str__(self: Self) -> str:
        """Show Substance data as string"""
        return (
            f"name={self.name}, user={shorten(self.user_id)}, "
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"show_coin={self.show_coin}, show_cost={self.show_cost}, show_decimals={self.show_decimals}, "
            f"show_time={self.show_time}, cost={self.cost}, cost_type={CostType(self.cost_type)}, "
            f"stats_type={StatsType(self.stats_type)}"
        )


@final
class Streak(_TimestampDBModel):
    """Streak database model"""

    __tablename__ = "streak"

    __table_args__ = (
        Index(
            "streak_active_substance_id",
            "substance_id",
            sqlite_where=text("end_date IS NULL"),
            unique=True,
        ),
        Index(
            "streak_substance_id_end_date",
            "substance_id",
            "end_date",
        ),
    )

    end_date: Mapped[datetime | None] = mapped_column(
        _ISODateTime,
        nullable=True,
    )
    id: Mapped[int] = mapped_column(
        autoincrement=True,
        primary_key=True,
    )
    start_date: Mapped[datetime] = mapped_column(
        _ISODateTime,
        default=get_datetime_now,
    )
    substance_id: Mapped[int] = mapped_column(ForeignKey("substance.id", ondelete="CASCADE"))

    substance: Mapped[Substance] = relationship(
        back_populates="streaks",
    )

    def __str__(self: Self) -> str:
        """Show Streak data as string"""
        rel_substance: Substance | None = self.__dict__.get("substance")
        substance_val = rel_substance.name if rel_substance else self.substance_id

        return (
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"start_date={format_datetime(self.start_date)}, "
            f"end_date={format_datetime(self.end_date) if self.end_date else None}, "
            f"substance={substance_val}"
        )


# endregion Models
