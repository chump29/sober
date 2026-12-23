"""Tests for authentication, user profile, caching, and OTP password resets"""

from re import search
from typing import TYPE_CHECKING, Final
from unittest.mock import patch
from uuid import uuid4

import pytest
from argon2 import PasswordHasher
from fastapi import status
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from whenever import Instant, ZonedDateTime

from auth import _USER_CACHE, _USER_LOCK, create_jwt, update_seen_at
from db import OTP, User
from dto import UserDTO
from tests.conftest import auth_headers
from tests.fake import fake
from utils import AvatarType, lower_strip

if TYPE_CHECKING:
    from email.message import EmailMessage
    from unittest.mock import AsyncMock

    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession

_BEARER: Final[str] = "Bearer"
_DUMMY_OTP: Final[str] = "000000"
_ALT_OTP: Final[str] = "999999"


async def _register_user(client: AsyncClient) -> tuple[str, str, str]:
    """Register randomized user and return (email, password, access_token)"""
    email = fake.email()
    password = fake.password()
    res = await client.post(
        "/api/auth/register",
        json={"email": email, "name": fake.first_name(), "password": password},
    )
    assert res.status_code == status.HTTP_201_CREATED
    return email, password, res.json()["access_token"]


def _extract_otp(smtp_mock: AsyncMock) -> str:
    """Extract 6-digit OTP from mocked SMTP EmailMessage"""
    await_args = smtp_mock.await_args
    assert await_args is not None
    msg: EmailMessage = await_args.args[0]
    plain = msg.get_body(preferencelist=("plain",))
    assert plain is not None
    match = search(r"\b(\d{6})\b", plain.get_content())
    assert match is not None
    return match.group(1)


@pytest.mark.anyio
async def test_reject_invalid_jwt_requests(client: AsyncClient) -> None:
    """Verify /api/user rejects missing, malformed, empty-sub, and unknown-user tokens"""
    assert (await client.get("/api/user")).status_code == status.HTTP_401_UNAUTHORIZED

    bad_auth = {"Authorization": f"{_BEARER} invalid.token.here"}
    assert (await client.get("/api/user", headers=bad_auth)).status_code == status.HTTP_401_UNAUTHORIZED

    empty_sub_headers = auth_headers(create_jwt("   "))
    assert (await client.get("/api/user", headers=empty_sub_headers)).status_code == status.HTTP_401_UNAUTHORIZED

    missing_user_headers = auth_headers(create_jwt(uuid4().hex))
    assert (await client.get("/api/user", headers=missing_user_headers)).status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.anyio
async def test_register_and_login(client: AsyncClient) -> None:
    """Verify user registration, duplicate rejection, and login credentials"""
    email = fake.email()
    name = fake.first_name()
    password = fake.password()

    reg = await client.post("/api/auth/register", json={"email": email, "name": name, "password": password})
    assert reg.status_code == status.HTTP_201_CREATED
    reg_body = reg.json()
    assert reg_body["access_token"]
    assert reg_body["token_type"] == _BEARER

    dup = await client.post("/api/auth/register", json={"email": email, "name": name, "password": password})
    assert dup.status_code == status.HTTP_409_CONFLICT

    bad_login = await client.post("/api/auth/login", json={"email": email, "password": "WrongPassword123!"})
    assert bad_login.status_code == status.HTTP_401_UNAUTHORIZED

    login = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == status.HTTP_200_OK
    assert login.json()["access_token"]


@pytest.mark.anyio
async def test_user_fetch_cache_and_evict(client: AsyncClient, db_session: AsyncSession) -> None:
    """Verify /api/user advances seen_at, caches user, and supports cache eviction"""
    email, _, token = await _register_user(client)
    headers = auth_headers(token)

    t1 = Instant.now().subtract(seconds=10).round("second", mode="floor").to_stdlib()
    t2 = Instant.now().subtract(seconds=5).round("second", mode="floor").to_stdlib()

    await db_session.execute(update(User).where(User.email == lower_strip(email)).values(seen_at=t1))
    await db_session.commit()

    with patch("api.get_datetime_now", side_effect=[t2, Instant.now().round("second", mode="floor").to_stdlib()]):
        first_user = await client.get("/api/user", headers=headers)
        second_user = await client.get("/api/user", headers=headers)

    assert first_user.status_code == status.HTTP_200_OK
    assert second_user.status_code == status.HTTP_200_OK
    assert second_user.json()["seen"] > first_user.json()["seen"]

    dto = UserDTO.model_validate(second_user.json())
    assert str(dto) == repr(dto)

    with _USER_LOCK:
        assert dto.user in _USER_CACHE

    evict = await client.delete("/api/user/evict", headers=headers)
    assert evict.status_code == status.HTTP_200_OK
    with _USER_LOCK:
        assert dto.user not in _USER_CACHE

    assert update_seen_at(dto.user, t2) is None


@pytest.mark.anyio
async def test_user_profile_updates(client: AsyncClient, db_session: AsyncSession) -> None:
    """Verify /api/user/update handles empty body, avatar updates, and deleted user 404"""
    email, _, token = await _register_user(client)
    headers = auth_headers(token)

    empty_upd = await client.patch("/api/user/update", headers=headers, json={})
    assert empty_upd.status_code == status.HTTP_400_BAD_REQUEST

    null_type = await client.patch("/api/user/update", headers=headers, json={"avatarType": None})
    assert null_type.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT

    new_type = fake.enum_value(AvatarType).value
    upd_type = await client.patch("/api/user/update", headers=headers, json={"avatarType": new_type})
    assert upd_type.status_code == status.HTTP_200_OK
    assert upd_type.json()["avatarType"] == new_type

    new_seed = uuid4().hex
    upd_seed = await client.patch("/api/user/update", headers=headers, json={"avatarSeed": new_seed})
    assert upd_seed.status_code == status.HTTP_200_OK
    assert upd_seed.json()["avatarSeed"] == new_seed

    clear_seed = await client.patch("/api/user/update", headers=headers, json={"avatarSeed": None})
    assert clear_seed.status_code == status.HTTP_200_OK
    assert clear_seed.json()["avatarSeed"] is None

    # Warm cache, delete DB row directly, and verify /api/user/update -> 404
    await client.get("/api/user", headers=headers)
    await db_session.execute(delete(User).where(User.email == lower_strip(email)))
    await db_session.commit()

    missing_upd = await client.patch("/api/user/update", headers=headers, json={"avatarSeed": uuid4().hex})
    assert missing_upd.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.anyio
async def test_rehash_outdated_password_and_register_race(client: AsyncClient, db_session: AsyncSession) -> None:
    """Verify Argon2 rehash on login and IntegrityError handling on register"""
    weak_hasher = PasswordHasher(time_cost=1, memory_cost=8192, parallelism=1)
    pw = "ValidPass123!"
    email = f"rehash_{uuid4().hex[:8]}@example.com"
    old_hash = weak_hasher.hash(pw)

    user = User(email=email, name="Rehash User", password=old_hash)
    db_session.add(user)
    await db_session.commit()

    res = await client.post("/api/auth/login", json={"email": email, "password": pw})
    assert res.status_code == status.HTTP_200_OK

    await db_session.refresh(user)
    assert user.password != old_hash

    with patch.object(db_session, "commit", side_effect=IntegrityError("stmt", {}, Exception("UNIQUE"))):
        race_res = await client.post(
            "/api/auth/register",
            json={
                "email": f"race_{uuid4().hex[:8]}@example.com",
                "name": "Race User",
                "password": "ValidPass123!",
            },
        )
    assert race_res.status_code == status.HTTP_409_CONFLICT


@pytest.mark.anyio
async def test_otp_validation_and_lockout(
    client: AsyncClient,
    db_session: AsyncSession,
    smtp_mock: AsyncMock,
) -> None:
    """Verify unknown email handling, OTP expiration, and 3-attempt lockout deletion"""
    email, _, _ = await _register_user(client)

    res_unknown = await client.post("/api/auth/forgot", json={"email": fake.email()})
    assert res_unknown.status_code == status.HTTP_202_ACCEPTED
    assert smtp_mock.await_count == 0

    assert (
        await client.post(
            "/api/auth/reset",
            json={"code": _DUMMY_OTP, "email": fake.email(), "password": fake.password()},
        )
    ).status_code == status.HTTP_400_BAD_REQUEST
    assert (
        await client.post("/api/auth/reset", json={"code": _DUMMY_OTP, "email": email, "password": fake.password()})
    ).status_code == status.HTTP_400_BAD_REQUEST

    # Expire OTP in DB -> reset returns 400 and deletes OTP
    assert (await client.post("/api/auth/forgot", json={"email": email})).status_code == status.HTTP_202_ACCEPTED
    code = _extract_otp(smtp_mock)

    db_user = await db_session.scalar(select(User).where(User.email == lower_strip(email)))
    assert db_user is not None
    past = ZonedDateTime.now("UTC").subtract(minutes=30).to_stdlib()
    await db_session.execute(update(OTP).where(OTP.user_id == db_user.user_id).values(expires=past))
    await db_session.commit()

    expired_res = await client.post("/api/auth/reset", json={"code": code, "email": email, "password": fake.password()})
    assert expired_res.status_code == status.HTTP_400_BAD_REQUEST
    assert await db_session.scalar(select(OTP).where(OTP.user_id == db_user.user_id)) is None

    # 3 wrong attempts -> deletes OTP
    smtp_mock.reset_mock()
    assert (await client.post("/api/auth/forgot", json={"email": email})).status_code == status.HTTP_202_ACCEPTED
    code = _extract_otp(smtp_mock)
    wrong_code = _DUMMY_OTP if code != _DUMMY_OTP else _ALT_OTP

    for _ in range(3):
        bad_otp = await client.post(
            "/api/auth/reset",
            json={"code": wrong_code, "email": email, "password": fake.password()},
        )
        assert bad_otp.status_code == status.HTTP_400_BAD_REQUEST

    assert await db_session.scalar(select(OTP).where(OTP.user_id == db_user.user_id)) is None


@pytest.mark.anyio
async def test_otp_reset_and_smtp_failure(
    client: AsyncClient,
    smtp_mock: AsyncMock,
) -> None:
    """Verify OTP overwrite, successful password reset, and SMTP failure resilience"""
    email, _, _ = await _register_user(client)

    assert (await client.post("/api/auth/forgot", json={"email": email})).status_code == status.HTTP_202_ACCEPTED
    smtp_mock.reset_mock()
    assert (await client.post("/api/auth/forgot", json={"email": email})).status_code == status.HTTP_202_ACCEPTED
    code = _extract_otp(smtp_mock)

    new_password = fake.password()
    reset_ok = await client.post("/api/auth/reset", json={"code": code, "email": email, "password": new_password})
    assert reset_ok.status_code == status.HTTP_204_NO_CONTENT

    login_ok = await client.post("/api/auth/login", json={"email": email, "password": new_password})
    assert login_ok.status_code == status.HTTP_200_OK

    smtp_mock.reset_mock()
    smtp_mock.side_effect = RuntimeError("SMTP connection failed")
    smtp_fail = await client.post("/api/auth/forgot", json={"email": email})
    assert smtp_fail.status_code == status.HTTP_202_ACCEPTED
