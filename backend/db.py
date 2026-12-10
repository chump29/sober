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


# ^ OOO
@final
class User(_DBModel):
    """User database model"""

    avatar_seed = CharField(
        max_length=LEN_UUID,
        null=True,
    )
    avatar_type = IntegerField(default=AvatarType.LANDSCAPE.value)
    created_at = ISODateTimeField(default=get_datetime_now)
    email = CharField(
        max_length=MAX_LEN_EMAIL,
        unique=True,
    )
    id = AutoField()
    seen_at = ISODateTimeField(default=get_datetime_now)
    name = CharField(max_length=MAX_LEN_STR)
    password = CharField(max_length=MAX_LEN_PASSWORD)
    updated_at = ISODateTimeField(default=get_datetime_now)
    user = CharField(
        default=lambda: uuid4().hex,
        max_length=LEN_UUID,
        unique=True,
    )

    def __str__(self: User) -> str:
        """Show User data as string"""
        return (
            f"name={self.name}, email={self.email}, user={shorten(self.user)}, "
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
    user_id = ForeignKeyField(
        backref="otp",
        column_name="user_id",
        field=User.user,
        model=User,
        on_delete="CASCADE",
        unique=True,
    )

    def __str__(self: OTP) -> str:
        """Show OTP data as string"""
        return (
            f"attempts={self.attempts}, hash={shorten(self.hash)}, "
            f"expires={format_datetime(self.expires)}, user={shorten(self.__data__['user_id'])}"
        )

    def __repr__(self: OTP) -> str:
        """Show OTP data as string representation"""
        return str(self)


@final
class Substance(_DBModel):
    """Substance database model"""

    cost = _DecimalFieldToDecimal(
        auto_round=True,
        decimal_places=2,
        default=Decimal,
    )
    cost_type = IntegerField(default=CostType.DAY.value)
    created_at = ISODateTimeField(default=get_datetime_now)
    date = ISODateTimeField(default=get_datetime_now)
    id = AutoField()
    name = CharField(max_length=MAX_LEN_STR)
    show_coin = BooleanField(default=False)
    show_cost = BooleanField(default=False)
    show_decimals = BooleanField(default=True)
    show_time = BooleanField(default=True)
    stats_type = IntegerField(default=StatsType.NONE.value)
    updated_at = ISODateTimeField(default=get_datetime_now)
    user_id = ForeignKeyField(
        backref="substances",
        column_name="user_id",
        field=User.user,
        model=User,
        on_delete="CASCADE",
    )

    def __str__(self: Substance) -> str:
        """Show Substance data as string"""
        return (
            f"name={self.name}, user={shorten(self.__data__['user_id'])}, "
            f"created_at={format_datetime(self.created_at)}, updated_at={format_datetime(self.updated_at)}, "
            f"date={format_datetime(self.date)}, "
            f"show_coin={self.show_coin}, show_cost={self.show_cost}, show_decimals={self.show_decimals}, "
            f"show_time={self.show_time}, cost={self.cost}, cost_type={CostType(self.cost_type)}, "
            f"stats_type={StatsType(self.stats_type)}"
        )

    def __repr__(self: Substance) -> str:
        """Show Substance data as string representation"""
        return str(self)


# endregion

# region Indexes

Substance.add_index(
    Substance.user_id,
    Substance.name,
    unique=True,
)

# endregion
