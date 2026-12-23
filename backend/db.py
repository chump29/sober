# pylint: disable=no-self-use,too-many-ancestors,unsubscriptable-object

"""Database"""

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Final, final
from uuid import uuid4

from sqlalchemy import Boolean, ForeignKey, Index, Integer, Numeric, String, Text, TypeDecorator, event, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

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
    from pathlib import Path

    from sqlalchemy.engine import Connection, Dialect
    from sqlalchemy.engine.interfaces import DBAPIConnection
    from sqlalchemy.pool import ConnectionPoolEntry

# region Init

DB_DIR: Final[Path] = env.DB_PATH.resolve()

DB_PATH: Final[Path] = (DB_DIR / env.DB_FILE).resolve()

if not DB_PATH.is_relative_to(DB_DIR):
    _MSG: Final[str] = "Invalid DB path"

    raise ValueError(_MSG)

DATABASE_URL: Final[str] = f"sqlite+aiosqlite:///{DB_PATH}"

ENGINE: Final[AsyncEngine] = create_async_engine(
    DATABASE_URL,
    connect_args={
        "isolation_level": None,
        "timeout": 5.0,
    },
)

ASYNC_SESSION_LOCAL: Final[async_sessionmaker[AsyncSession]] = async_sessionmaker(
    bind=ENGINE,
    class_=AsyncSession,
    expire_on_commit=False,
)


@event.listens_for(ENGINE.sync_engine, "connect")
def _sqlite_pragmas(dbapi_connection: DBAPIConnection, connection_record: ConnectionPoolEntry) -> None:
    """SQLite pragmas"""
    del connection_record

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


async def create_tables() -> None:
    """Create database tables"""
    async with ENGINE.begin() as conn:
        await conn.run_sync(_DBModel.metadata.create_all)


# endregion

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

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> str | None:
        """Convert datetime to ISO"""
        del self, dialect

        return value.isoformat() if value is not None else None

    def process_literal_param(self, value: datetime | None, dialect: Dialect) -> str:
        """Convert literal datetime to SQL string"""
        del self, dialect

        return f"'{value.isoformat()}'" if value is not None else "NULL"

    def process_result_value(self, value: str | None, dialect: Dialect) -> datetime | None:
        """Convert ISO to datetime"""
        del self, dialect

        return datetime.fromisoformat(value) if value is not None else None


@final
class _DecimalTwoPlaces(TypeDecorator[Decimal]):
    """Convert to Decimal instead of str"""

    impl = Numeric(precision=10, scale=2, asdecimal=True)
    cache_ok = True

    def process_bind_param(self, value: Decimal | float | str | None, dialect: Dialect) -> Decimal | None:
        """Quantize value during save"""
        del self, dialect

        return _quantize_decimal(value)

    def process_literal_param(self, value: Decimal | float | str | None, dialect: Dialect) -> str:
        """Convert literal decimal to SQL string"""
        del self, dialect

        quantized = _quantize_decimal(value)
        return str(quantized) if quantized is not None else "NULL"

    def process_result_value(self, value: Decimal | float | str | None, dialect: Dialect) -> Decimal | None:
        """Quantize value on get"""
        del self, dialect

        return _quantize_decimal(value)


# endregion


# region Base Models


class _DBModel(DeclarativeBase):
    """Base database model"""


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


# endregion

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
    avatar_type: Mapped[int] = mapped_column(
        Integer,
        default=AvatarType.GLASS.value,
    )
    email: Mapped[str] = mapped_column(
        String(MAX_LEN_EMAIL),
        unique=True,
    )
    id: Mapped[int] = mapped_column(
        Integer,
        autoincrement=True,
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(
        String(MAX_LEN_STR),
    )
    password: Mapped[str] = mapped_column(
        String(MAX_LEN_PASSWORD),
    )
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

    def __str__(self: User) -> str:
        """Show User data as string"""
        return (
            f"name={self.name}, email={self.email}, user_id={shorten(self.user_id)}, "
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"seen_at={format_datetime(self.seen_at)}, avatar_seed={self.avatar_seed}, "
            f"avatar_type={AvatarType(self.avatar_type)}"
        )

    def __repr__(self: User) -> str:
        """Show User data as string representation"""
        return str(self)


@final
class OTP(_DBModel):
    """OTP database model"""

    __tablename__ = "otp"

    attempts: Mapped[int] = mapped_column(
        Integer,
        default=0,
    )
    hash: Mapped[str] = mapped_column(
        String(MAX_LEN_STR),
    )
    expires: Mapped[datetime] = mapped_column(
        _ISODateTime,
    )
    id: Mapped[int] = mapped_column(
        Integer,
        autoincrement=True,
        primary_key=True,
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("user.user_id", ondelete="CASCADE"),
        unique=True,
    )

    user: Mapped[User] = relationship(back_populates="otp")

    def __str__(self: OTP) -> str:
        """Show OTP data as string"""
        return (
            f"attempts={self.attempts}, hash={shorten(self.hash)}, "
            f"expires={format_datetime(self.expires)}, user={shorten(self.user_id)}"
        )

    def __repr__(self: OTP) -> str:
        """Show OTP data as string representation"""
        return str(self)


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
    cost_type: Mapped[int] = mapped_column(
        Integer,
        default=CostType.DAY.value,
    )
    id: Mapped[int] = mapped_column(
        Integer,
        autoincrement=True,
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(
        String(MAX_LEN_STR),
    )
    show_coin: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
    )
    show_cost: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
    )
    show_decimals: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
    )
    show_time: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
    )
    stats_type: Mapped[int] = mapped_column(
        Integer,
        default=StatsType.NONE.value,
    )
    user_id: Mapped[str] = mapped_column(ForeignKey("user.user_id", ondelete="CASCADE"))

    user: Mapped[User] = relationship(
        back_populates="substances",
    )

    streaks: Mapped[list[Streak]] = relationship(
        back_populates="substance",
        cascade="all, delete-orphan",
    )

    def __str__(self: Substance) -> str:
        """Show Substance data as string"""
        return (
            f"name={self.name}, user={shorten(self.user_id)}, "
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"show_coin={self.show_coin}, show_cost={self.show_cost}, show_decimals={self.show_decimals}, "
            f"show_time={self.show_time}, cost={self.cost}, cost_type={CostType(self.cost_type)}, "
            f"stats_type={StatsType(self.stats_type)}"
        )

    def __repr__(self: Substance) -> str:
        """Show Substance data as string representation"""
        return str(self)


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
        Integer,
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

    def __str__(self: Streak) -> str:
        """Show Streak data as string"""
        rel_substance: Final[Substance | None] = self.__dict__.get("substance")
        substance_val: str | int = rel_substance.name if rel_substance else self.substance_id

        return (
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"start_date={format_datetime(self.start_date)}, "
            f"end_date={format_datetime(self.end_date) if self.end_date else None}, "
            f"substance={substance_val}"
        )

    def __repr__(self: Streak) -> str:
        """Show Streak data as string representation"""
        return str(self)


# endregion
