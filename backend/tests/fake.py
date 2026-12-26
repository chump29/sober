#!.venv/bin/python

"""Provides fake data"""

from decimal import Decimal
from typing import TYPE_CHECKING, Final, Self
from uuid import uuid4

from faker import Faker
from whenever import Instant, ItemizedDateDelta

from auth import create_jwt, generate_otp
from dto import MAX_LEN_STR, MIN_LEN_STR

if TYPE_CHECKING:
    from datetime import datetime
    from enum import Enum

# ^ https://faker.readthedocs.io/en/stable/providers.html


class Fake:
    """Fake data"""

    def __init__(self: Self) -> None:
        """Initialization"""
        self._fake = Faker()

    def boolean(self: Self) -> bool:
        """Get boolean"""
        return self._fake.boolean()

    def cost(self: Self) -> Decimal:
        """Get Cost"""
        precision = 2

        val = self._fake.pydecimal(
            max_value=100.0,
            min_value=10.0,
            positive=True,
            right_digits=precision,
        )

        return val.quantize(Decimal(10) ** -precision)

    def date_time(self: Self) -> datetime:
        """Get UTC datetime in the past"""
        years_ago = 5

        days_ago = (
            ItemizedDateDelta(years=years_ago)
            .in_units(["days"], relative_to=Instant.now().to_tz("UTC").date())
            .get("days")
            or 0
        )

        return (
            Instant.now()
            .subtract(
                hours=self._fake.random_int(
                    min=1,
                    max=days_ago * 24,
                )
            )
            .to_stdlib()
        )

    def email(self: Self) -> str:
        """Get email"""
        return self._fake.email()

    def enum_value[E: Enum](
        self: Self,
        enum: type[E],
    ) -> E:
        """Get Enum value"""
        return self._fake.enum(enum)

    def first_name(self: Self) -> str:
        """Get first name"""
        return self._fake.first_name()

    def hash(self: Self) -> str:
        """Get SHA256 hash"""
        return self._fake.sha256()

    def id(self: Self) -> int:
        """Get integer"""
        return self._fake.random_int(
            min=1,
            max=100,
        )

    # ^ OOO
    @staticmethod
    def uuid() -> str:
        """Get UUIDv4 (without hyphens)"""
        return uuid4().hex

    def jwt(self: Self) -> str:
        """Get JWT"""
        return create_jwt(self.uuid())

    @staticmethod
    def otp() -> str:
        """Get OTP"""
        return generate_otp()

    def password(self: Self) -> str:
        """Get password"""
        return self._fake.password(length=self._fake.random_int(min=MIN_LEN_STR, max=MAX_LEN_STR))

    def substance_name(self: Self) -> str:
        """Get substance name"""
        return self._fake.word(part_of_speech="noun").title()


fake: Final = Fake()
