#!.venv/bin/python

"""Provides fake data"""

from decimal import Decimal
from typing import TYPE_CHECKING, Final, Self

from mimesis import Development, Numeric, Person, Text, random
from whenever import Instant, ItemizedDateDelta

if TYPE_CHECKING:
    from datetime import datetime
    from enum import Enum


class Fake:
    """Fake data"""

    def __init__(self: Self) -> None:
        """Initialization"""
        self._development = Development()
        self._numeric = Numeric()
        self._random = random.Random()
        self._text = Text()
        self._person = Person()

    def boolean(self: Self) -> bool:
        """Get boolean"""
        return self._development.boolean()

    def decimal(self: Self, start: float = 10.0, end: float = 100.0, precision: int = 2) -> Decimal:
        """Get Decimal"""
        val = Decimal(str(self._numeric.float_number(start=start, end=end, precision=precision)))

        return val.quantize(Decimal(f"1e-{precision}"))

    def enum_value[E: Enum](self: Self, enum: type[E]) -> E:
        """Get Enum value"""
        return self._random.choice_enum_item(enum)

    def date_time(self: Self, years_ago: int = 5) -> datetime:
        """Get UTC datetime in the past"""
        days_ago = (
            ItemizedDateDelta(years=years_ago)
            .in_units(["days"], relative_to=Instant.now().to_tz("UTC").date())
            .get("days")
            or 0
        )

        return Instant.now().subtract(hours=self._numeric.integer_number(1, days_ago * 24)).to_stdlib()

    def integer(self: Self, start: int = 1, end: int = 100) -> int:
        """Get integer"""
        return self._numeric.integer_number(start=start, end=end)

    def word(self: Self) -> str:
        """Get word"""
        return self._text.word()

    def first_name(self: Self) -> str:
        """Get first name"""
        return self._person.first_name()

    def email(self: Self) -> str:
        """Get unique email"""
        return self._person.email()

    def password(self: Self, length: int = 12) -> str:
        """Get password"""
        return self._person.password(length=length)


fake: Final = Fake()
