"""Polyfactory for DTOs"""

from polyfactory import Use
from polyfactory.factories.pydantic_factory import ModelFactory
from polyfactory.factories.sqlalchemy_factory import SQLAlchemyFactory

from db import OTP, Streak, Substance, User
from dto import (
    ForgotPasswordData,
    JWTResponse,
    LoginData,
    RegisterData,
    ResetPasswordData,
    StreakDTO,
    SubstanceDTO,
    UpdateStreakData,
    UpdateUserData,
    UserDTO,
)
from tests.fake import fake
from utils import AvatarType, CostType, StatsType, get_datetime_now

# region DTOs


class ForgotPasswordDataFactory(ModelFactory[ForgotPasswordData]):
    """ForgotPasswordData factory"""


class JWTResponseFactory(ModelFactory[JWTResponse]):
    """JWTResponse factory"""

    access_token = Use(fake.jwt)


class LoginDataFactory(ModelFactory[LoginData]):
    """LoginData factory"""

    password = Use(fake.password)


class RegisterDataFactory(LoginDataFactory):
    """RegisterData factory"""

    __model__ = RegisterData

    name = Use(fake.first_name)


class ResetPasswordDataFactory(LoginDataFactory):
    """ResetPasswordData factory"""

    __model__ = ResetPasswordData

    code = Use(fake.otp)


class StreakDTOFactory(ModelFactory[StreakDTO]):
    """StreakDTO factory"""

    __use_defaults__ = True

    start_date = Use(fake.date_time)


class SubstanceDTOFactory(ModelFactory[SubstanceDTO]):
    """SubstanceDTO factory"""

    __use_defaults__ = True

    cost = Use(fake.cost)
    id = Use(fake.id)
    name = Use(fake.substance_name)


class UpdateStreakDataFactory(ModelFactory[UpdateStreakData]):
    """UpdateStreakData factory"""

    start_date = Use(fake.date_time)


class UpdateUserDataFactory(ModelFactory[UpdateUserData]):
    """UpdateUserData factory"""

    avatar_seed = Use(fake.uuid)
    avatar_type = Use(
        fake.enum_value,
        AvatarType,
    )


class UserDTOFactory(ModelFactory[UserDTO]):
    """UserDTO factory"""

    avatar_seed = Use(fake.uuid)
    avatar_type = Use(
        fake.enum_value,
        AvatarType,
    )
    name = Use(fake.first_name)
    seen = Use(get_datetime_now)
    user = Use(fake.uuid)


# endregion DTOs

# region DB


# ^ OOO
class UserFactory(SQLAlchemyFactory[User]):
    """User factory"""

    __set_relationships__ = False

    avatar_seed = Use(fake.uuid)
    avatar_type = Use(lambda: fake.enum_value(AvatarType).value)
    created_at = Use(get_datetime_now)
    email = Use(fake.email)
    name = Use(fake.first_name)
    password = Use(fake.password)
    seen_at = Use(get_datetime_now)
    updated_at = Use(get_datetime_now)
    user_id = Use(fake.uuid)


class OTPFactory(SQLAlchemyFactory[OTP]):
    """OTP factory"""

    __set_relationships__ = False
    __use_defaults__ = True

    expires = Use(get_datetime_now)
    hash = Use(fake.hash)
    user_id = Use(fake.uuid)


# ^ OOO
class SubstanceFactory(SQLAlchemyFactory[Substance]):
    """Substance factory"""

    __set_relationships__ = False

    cost = Use(fake.cost)
    cost_type = Use(lambda: fake.enum_value(CostType).value)
    created_at = Use(get_datetime_now)
    name = Use(fake.substance_name)
    stats_type = Use(lambda: fake.enum_value(StatsType).value)
    updated_at = Use(get_datetime_now)
    user_id = Use(fake.uuid)


class StreakFactory(SQLAlchemyFactory[Streak]):
    """Streak factory"""

    __set_relationships__ = False

    created_at = Use(get_datetime_now)
    end_date = None
    start_date = Use(fake.date_time)
    updated_at = Use(get_datetime_now)


# endregion DB
