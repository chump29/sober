"""DTOs"""

from datetime import timedelta
from decimal import Decimal
from typing import Annotated, Final, LiteralString, final

from pydantic import (
    AwareDatetime,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    SecretStr,
    StrictInt,
    StrictStr,
    field_validator,
    model_validator,
)
from pydantic.main import BaseModel as DTOModel

from utils import (
    LEN_UUID,
    MAX_LEN_STR,
    MIN_LEN_STR,
    OTP_LEN,
    UUID_PATTERN,
    AvatarType,
    CostType,
    StatsType,
    format_datetime,
    get_datetime_now,
    log,
    sanitize,
    shorten,
)

# region Helpers

type _DecimalToFloat = Annotated[Decimal, PlainSerializer(float, return_type=float)]

_SKEW: Final[timedelta] = timedelta(seconds=5)

# endregion

# region DTOs


class _BaseValidation(DTOModel):
    """Base domain model"""

    # * NOTE: FastAPI handles serialization aliases
    model_config = ConfigDict(
        extra="ignore",
        from_attributes=True,
        frozen=True,
        validate_by_name=True,
    )


class LoginData(_BaseValidation):
    """Login data"""

    email: EmailStr
    password: SecretStr = Field(
        max_length=MAX_LEN_STR,
        min_length=MIN_LEN_STR,
    )

    def __str__(self: LoginData) -> str:
        """Show LoginData data as string"""
        return f"email={self.email}"

    def __repr__(self: LoginData) -> str:
        """Show LoginData data as string representation"""
        return str(self)


@final
class ForgotPasswordData(_BaseValidation):
    """Forgot password data"""

    email: EmailStr

    def __str__(self: ForgotPasswordData) -> str:
        """Show ForgotPasswordData as string"""
        return f"email={self.email}"

    def __repr__(self: ForgotPasswordData) -> str:
        """Show ForgotPasswordData as string representation"""
        return str(self)


@final
class JWTResponse(_BaseValidation):
    """JWT Response"""

    access_token: StrictStr = Field(min_length=1)
    token_type: StrictStr = Field(default="Bearer")

    def __str__(self: JWTResponse) -> str:
        """Show JWTResponse data as string"""
        return f"access_token={shorten(self.access_token)}, token_type={self.token_type}"

    def __repr__(self: JWTResponse) -> str:
        """Show JWTResponse data as string representation"""
        return str(self)


@final
class RegisterData(LoginData):
    """Registration data"""

    name: StrictStr = Field(
        max_length=MAX_LEN_STR,
        min_length=1,
    )

    @field_validator("name", mode="before")  # must be first decorator
    @classmethod
    def _sanitize_name(cls: type[RegisterData], name: object) -> object:
        """Sanitize display name"""
        return sanitize(name) if isinstance(name, str) else name

    def __str__(self: RegisterData) -> str:
        """Show RegisterData data as string"""
        return f"{super().__str__()}, name={self.name}"

    def __repr__(self: RegisterData) -> str:
        """Show RegisterData data as string representation"""
        return str(self)


@final
class ResetPasswordData(LoginData):
    """Reset password data"""

    code: StrictStr = Field(
        max_length=OTP_LEN,
        min_length=OTP_LEN,
        pattern=rf"^\d{{{OTP_LEN}}}$",
    )

    def __str__(self: ResetPasswordData) -> str:
        """Show ResetPasswordData as string"""
        return super().__str__()

    def __repr__(self: ResetPasswordData) -> str:
        """Show ResetPasswordData as string representation"""
        return str(self)


@final
class StreakDTO(_BaseValidation):
    """Streak domain model"""

    end_date: AwareDatetime | None = Field(
        alias="endDate",
        default=None,
    )
    start_date: AwareDatetime = Field(alias="startDate")

    @model_validator(mode="after")
    def _check_date_order(self: StreakDTO) -> StreakDTO:
        """Ensure end_date is not before start_date"""
        if self.end_date is not None and self.end_date < self.start_date:
            msg: Final[str] = "End date cannot be before start date"

            log(msg, str(self))

            raise ValueError(msg)

        return self

    def __str__(self: StreakDTO) -> str:
        """Show StreakDTO data as string"""
        end: Final[str | None] = format_datetime(self.end_date) if self.end_date else None

        return f"startDate={format_datetime(self.start_date)}, endDate={end}"

    def __repr__(self: StreakDTO) -> str:
        """Show StreakDTO data as string representation"""
        return str(self)


@final
class SubstanceDTO(_BaseValidation):
    """Substance domain model"""

    cost: _DecimalToFloat = Field(
        decimal_places=2,
        ge=0.0,
    )
    cost_type: StrictInt = Field(
        alias="costType",
        ge=0,
        lt=len(CostType),
    )
    id: StrictInt | None = Field(
        default=None,
        gt=0,
    )
    name: StrictStr = Field(
        max_length=MAX_LEN_STR,
        min_length=1,
    )
    show_coin: bool = Field(alias="showCoin")
    show_cost: bool = Field(alias="showCost")
    show_decimals: bool = Field(alias="showDecimals")
    show_time: bool = Field(alias="showTime")
    stats_type: StrictInt = Field(
        alias="statsType",
        ge=0,
        lt=len(StatsType),
    )
    streaks: list[StreakDTO] = Field(default_factory=list)

    @field_validator("name", mode="before")  # must be first decorator
    @classmethod
    def _sanitize_name(cls: type[SubstanceDTO], name: str) -> str:
        """Sanitize name"""
        return sanitize(name)

    def __str__(self: SubstanceDTO) -> str:
        """Show SubstanceDTO data as string"""
        return (
            f"name={self.name}, "
            f"showCoin={self.show_coin}, showCost={self.show_cost}, showDecimals={self.show_decimals}, "
            f"showTime={self.show_time}, cost={self.cost}, costType={CostType(self.cost_type).name.title()}, "
            f"statsType={StatsType(self.stats_type).name.title()}"
        )

    def __repr__(self: SubstanceDTO) -> str:
        """Show SubstanceDTO data as string representation"""
        return str(self)


@final
class UpdateStreakData(_BaseValidation):
    """Update streak data"""

    start_date: AwareDatetime = Field(alias="startDate")

    @field_validator("start_date")  # must be first decorator
    @classmethod
    def _future_date(cls: type[UpdateStreakData], date: AwareDatetime) -> AwareDatetime:
        """Check date"""
        if date > get_datetime_now() + _SKEW:
            msg: Final[str] = "Date cannot be in the future"

            log(msg, format_datetime(date))

            raise ValueError(msg)

        return date

    def __str__(self: UpdateStreakData) -> str:
        """Show UpdateStreakData data as string"""
        return f"startDate={format_datetime(self.start_date)}"

    def __repr__(self: UpdateStreakData) -> str:
        """Show UpdateStreakData data as string representation"""
        return str(self)


@final
class UpdateUserData(_BaseValidation):
    """Update user data"""

    avatar_seed: StrictStr | None = Field(
        alias="avatarSeed",
        default=None,
        max_length=LEN_UUID,
        min_length=LEN_UUID,
        pattern=UUID_PATTERN,
    )
    avatar_type: StrictInt | None = Field(
        alias="avatarType",
        default=None,
        ge=0,
        lt=len(AvatarType),
    )

    @field_validator("avatar_type")  # must be first decorator
    @classmethod
    def _reject_null_avatar_type(cls: type[UpdateUserData], value: int | None) -> int:
        """Disallow explicit null for avatarType"""
        if value is None:
            msg: Final[str] = "avatarType cannot be null"

            raise ValueError(msg)

        return value

    def __str__(self: UpdateUserData) -> str:
        """Show UpdateUserData data as string"""
        avatar_type: Final[LiteralString | None] = (
            AvatarType(self.avatar_type).name.title() if self.avatar_type is not None else None
        )
        return f"avatarSeed={self.avatar_seed}, avatarType={avatar_type}"

    def __repr__(self: UpdateUserData) -> str:
        """Show UpdateUserData data as string representation"""
        return str(self)


@final
class UserDTO(_BaseValidation):
    """User domain model"""

    avatar_seed: StrictStr | None = Field(
        alias="avatarSeed",
        default=None,
        max_length=LEN_UUID,
        min_length=LEN_UUID,
        pattern=UUID_PATTERN,
    )
    avatar_type: StrictInt = Field(
        alias="avatarType",
        ge=0,
        lt=len(AvatarType),
    )
    email: EmailStr
    name: StrictStr = Field(
        max_length=MAX_LEN_STR,
        min_length=1,
    )
    seen: AwareDatetime = Field(validation_alias="seen_at")
    user: StrictStr = Field(
        max_length=LEN_UUID,
        min_length=LEN_UUID,
        pattern=UUID_PATTERN,
        validation_alias="user_id",
    )

    def __str__(self: UserDTO) -> str:
        """Show UserDTO data as string"""
        return (
            f"email={self.email}, name={self.name}, user={shorten(self.user)}, seen={format_datetime(self.seen)}, "
            f"avatarSeed={self.avatar_seed}, avatarType={AvatarType(self.avatar_type).name.title()}"
        )

    def __repr__(self: UserDTO) -> str:
        """Show UserDTO data as string representation"""
        return str(self)


# endregion
