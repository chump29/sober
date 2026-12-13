"""Database"""

from decimal import Decimal
from typing import TYPE_CHECKING, Final, final
from uuid import uuid4

from peewee import (
    AutoField,
    BooleanField,
    CharField,
    DecimalField,
    ForeignKeyField,
    IntegerField,
    Model as DatabaseModel,
    SqliteDatabase,
    SQL,
)
from playhouse.sqlite_ext import ISODateTimeField  # ty: ignore[missing-module-member] # pyright: ignore[reportAttributeAccessIssue] # pylint: disable=line-too-long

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
    from collections.abc import Sequence
    from datetime import datetime
    from pathlib import Path

# region Init

DB_DIR: Final[Path] = env.DB_PATH.resolve()

DB_PATH: Final[Path] = (DB_DIR / env.DB_FILE).resolve()

if not DB_PATH.is_relative_to(DB_DIR):
    _MSG: Final[str] = "Invalid DB path"

    raise ValueError(_MSG)

DB: Final[SqliteDatabase] = SqliteDatabase(
    database=str(DB_PATH),
    pragmas={
        "busy_timeout": 3000,
        "foreign_keys": True,
        "journal_mode": "WAL",
        "synchronous": "NORMAL",
    },
)

# endregion

# region Converters


@final
class _DecimalFieldToDecimal(DecimalField):
    """Convert to Decimal instead of str"""

    def python_value(self, value: str | Decimal | None) -> Decimal | None:
        """Convert to Decimal with two digits"""
        return (
            Decimal(value).quantize(Decimal("0.01")) if value is not None and not isinstance(value, Decimal) else value
        )


# endregion

# region Models


class _DBModel(DatabaseModel):
    """Base database model"""

    class Meta:
        """Metadata"""

        abstract = True
        database: SqliteDatabase = DB


class _TimestampDBModel(DatabaseModel):
    """Base database model with timestamps"""

    created_at: datetime = ISODateTimeField(default=get_datetime_now)
    updated_at: datetime = ISODateTimeField(default=get_datetime_now)

    class Meta:
        """Metadata"""

        abstract = True
        database: SqliteDatabase = DB


# ^ OOO
@final
class User(_TimestampDBModel):
    """User database model"""

    avatar_seed = CharField(
        max_length=LEN_UUID,
        null=True,
    )
    avatar_type = IntegerField(default=AvatarType.GLASS.value)
    email = CharField(
        max_length=MAX_LEN_EMAIL,
        unique=True,
    )
    id = AutoField()
    name = CharField(max_length=MAX_LEN_STR)
    password = CharField(max_length=MAX_LEN_PASSWORD)
    seen_at: datetime = ISODateTimeField(default=get_datetime_now)
    user_id = CharField(
        default=lambda: uuid4().hex,
        max_length=LEN_UUID,
        unique=True,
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

    attempts = IntegerField(default=0)
    hash = CharField(max_length=MAX_LEN_STR)
    expires = ISODateTimeField()
    id = AutoField()
    user = ForeignKeyField(
        field=User.user_id,
        model=User,
        on_delete="CASCADE",
        unique=True,
    )

    def __str__(self: OTP) -> str:
        """Show OTP data as string"""
        return (
            f"attempts={self.attempts}, hash={shorten(self.hash)}, "
            f"expires={format_datetime(self.expires)}, user={shorten(self.__data__.get('user'))}"
        )

    def __repr__(self: OTP) -> str:
        """Show OTP data as string representation"""
        return str(self)


# ^ OOO
@final
class Substance(_TimestampDBModel):
    """Substance database model"""

    cost = _DecimalFieldToDecimal(
        auto_round=True,
        decimal_places=2,
        default=Decimal,
    )
    cost_type = IntegerField(default=CostType.DAY.value)
    id = AutoField()
    name = CharField(max_length=MAX_LEN_STR)
    show_coin = BooleanField(default=False)
    show_cost = BooleanField(default=False)
    show_decimals = BooleanField(default=True)
    show_time = BooleanField(default=True)
    stats_type = IntegerField(default=StatsType.NONE.value)
    user = ForeignKeyField(
        field=User.user_id,
        model=User,
        on_delete="CASCADE",
    )

    if TYPE_CHECKING:
        streaks: Sequence[Streak]  # backref

    def __str__(self: Substance) -> str:
        """Show Substance data as string"""
        return (
            f"name={self.name}, user={shorten(self.__data__.get('user'))}, "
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

    end_date: datetime | None = ISODateTimeField(null=True)
    id = AutoField()
    start_date: datetime = ISODateTimeField(default=get_datetime_now)
    substance = ForeignKeyField(
        backref="streaks",
        field=Substance.id,
        model=Substance,
        on_delete="CASCADE",
    )

    def __str__(self: Streak) -> str:
        """Show Streak data as string"""
        rel_substance: Final[Substance | None] = self.__rel__.get("substance")

        # * NOTE: fall back to Substance.id if Substance is not loaded
        substance_val: str | int | None = rel_substance.name if rel_substance else self.__data__.get("substance")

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

# region Indexes

Streak.add_index(
    Streak.substance,
    name="streak_active_substance_id",
    unique=True,
    where=SQL("end_date IS NULL"),
)

Substance.add_index(
    Substance.user,
    Substance.name,
    unique=True,
)

# endregion
