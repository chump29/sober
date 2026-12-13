#!.venv/bin/python

# pylint: disable=not-callable

"""CRUD and Auth tests"""

from asyncio import run as run_async
from re import search
from typing import TYPE_CHECKING, Final
from unittest.mock import patch
from uuid import uuid4

from argon2 import PasswordHasher
from behave import given, then, when
from box import Box
from environment import get_new_substance
from fake import fake
from fastapi import status
from loadfig import pyproject as load_pyproject
from peewee import IntegrityError
from pydantic import SecretStr, ValidationError
from whenever import Instant, ZonedDateTime

from api import get_favicon, get_substances, get_version

# pylint: disable=import-private-name
from auth import _get_cached_user, create_jwt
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
from env import env
from utils import AvatarType, get_datetime_now, lower_strip

if TYPE_CHECKING:
    from datetime import datetime
    from email.message import EmailMessage

    from behave.runner import Context
    from cachetools import CacheInfo


def _auth_headers(token: str) -> dict[str, str]:
    """Return Bearer headers"""
    return {"Authorization": f"Bearer {token}"}


# region Stringify DTOs and DB models


@given("that DTOs and DB models should stringify")
def stringify_models(_: Context) -> None:
    """Prepare DTO and DB model stringify checks"""


@when("DTOs and DB models are output")
def output_models(context: Context) -> None:
    """Instantiate DTOs and DB models and verify str/repr parity"""
    now = get_datetime_now()
    uid = uuid4().hex
    email = fake.email()
    pwd = SecretStr(fake.password())

    items: list[object] = [
        get_new_substance(),
        LoginData(email=email, password=pwd),
        ForgotPasswordData(email=email),
        JWTResponse(access_token=uid),
        RegisterData(email=email, name=fake.first_name(), password=pwd),
        ResetPasswordData(code="123456", email=email, password=pwd),
        UpdateStreakData(startDate=now),
        UpdateUserData(avatarSeed=uid, avatarType=AvatarType.WAVES.value),
        User(
            created_at=now,
            email=email,
            name=fake.first_name(),
            password=pwd.get_secret_value(),
            seen_at=now,
            user_id=uid,
        ),
        Substance(
            created_at=now,
            name=fake.word(),
            updated_at=now,
            user_id=uid,
        ),
        OTP(
            attempts=0,
            expires=now,
            hash="deadbeef",
            user_id=uid,
        ),
        Streak(
            created_at=now,
            end_date=None,
            start_date=now,
            substance_id=1,
            updated_at=now,
        ),
        StreakDTO(startDate=now),
    ]

    context.stringified_items = [str(item) for item in items]
    for item, rendered in zip(items, context.stringified_items, strict=True):
        assert repr(item) == rendered, f"Invalid repr for {type(item).__name__}"

    future_dt = Instant.now().add(hours=1).to_stdlib()
    past_dt = Instant.now().subtract(hours=5).to_stdlib()
    earlier_dt = Instant.now().subtract(hours=10).to_stdlib()

    for factory in (
        lambda: StreakDTO(startDate=future_dt),
        lambda: StreakDTO(startDate=past_dt, endDate=earlier_dt),
    ):
        try:
            factory()
        except ValidationError:
            pass
        else:
            msg: str = "Expected ValidationError for invalid StreakDTO dates"
            raise AssertionError(msg)


@then("all DTOs and DB models should stringify cleanly")
def verify_models_stringified(context: Context) -> None:
    """Verify every DTO and DB model produced a non-empty string"""
    assert context.stringified_items, "No items stringified"
    assert all(isinstance(s, str) and len(s) > 0 for s in context.stringified_items), "Empty string output"


# endregion

# region Get version


@given("a request for the version")
def request_version(context: Context) -> None:
    """Request version"""
    pyproject: Final[Box] = Box(load_pyproject(), frozen_box=True)
    context.real_version = pyproject.project.version


@when("/version API endpoint is called")
def call_get_version(context: Context) -> None:
    """Call /version API"""
    context.version = get_version()


@then("port {port} is used")
def verify_port(_: Context, port: str) -> None:
    """Verify port"""
    assert int(port.replace('"', "")) == env.API_PORT, f"Invalid port: {port}"


@then("version is returned")
def version_returned(context: Context) -> None:
    """Return version"""
    assert context.real_version == context.version, "Invalid get_version results"


@then("version is cached")
def verify_cache(_: Context) -> None:
    """Verify cache"""
    cache: Final[CacheInfo] = get_version.cache_info()
    assert cache.hits == 1, "Version not cached (hits)"
    assert cache.misses == 1, "Version not cached (misses)"


# endregion

# region Get favicon


@given("that a browser makes a request for favicon")
def request_favicon(_: Context) -> None:
    """Request favicon"""


@when("/favicon.ico API endpoint is called")
def call_favicon(context: Context) -> None:
    """Call /favicon API"""
    context.favicon = run_async(get_favicon())


@then("Nothing is returned")
def favicon_return(context: Context) -> None:
    """Nothing is returned"""
    assert not context.favicon, "Invalid /favicon results"


# endregion

# region HTTP client & JWT checks


@given("an HTTP test client")
def setup_http_client(_: Context) -> None:
    """Ensure HTTP test client exists"""


@when("/api/user is called without a token")
def http_user_no_token(context: Context) -> None:
    """Call /api/user without Authorization header"""
    context.response = context.http_client.get("/api/user")


@when("/api/user is called with an invalid token")
def http_user_invalid_token(context: Context) -> None:
    """Call /api/user with malformed token"""
    context.response = context.http_client.get(
        "/api/user",
        headers={"Authorization": "Bearer invalid.token.here"},
    )


@when("/api/user is called with an empty sub token")
def http_user_empty_sub(context: Context) -> None:
    """Call /api/user with valid JWT containing whitespace-only sub"""
    token: Final[str] = create_jwt("   ")
    context.response = context.http_client.get("/api/user", headers=_auth_headers(token))


@when("/api/user is called with a token for a nonexistent user")
def http_user_missing_sub(context: Context) -> None:
    """Call /api/user with valid JWT for missing user UUID"""
    token: Final[str] = create_jwt(uuid4().hex)
    context.response = context.http_client.get("/api/user", headers=_auth_headers(token))


@then("HTTP status {code:d} is returned")
def verify_http_status(context: Context, code: int) -> None:
    """Verify HTTP response status code"""
    assert context.response.status_code == code, (
        f"Expected HTTP {code}, got {context.response.status_code}: {context.response.text}"
    )


# endregion

# region Register, login, fetch, update, and evict user


@when("/api/auth/register is called with valid data")
def http_register_user(context: Context) -> None:
    """Register new user"""
    context.response = context.http_client.post(
        "/api/auth/register",
        json={
            "email": context.user_email,
            "name": context.user_name,
            "password": context.user_password,
        },
    )


@when("/api/auth/register is called again with the same email")
def http_register_duplicate(context: Context) -> None:
    """Attempt duplicate email registration"""
    context.response = context.http_client.post(
        "/api/auth/register",
        json={
            "email": context.user_email,
            "name": context.user_name,
            "password": context.user_password,
        },
    )


@when("/api/auth/login is called with wrong password")
def http_login_wrong_password(context: Context) -> None:
    """Attempt login with wrong password"""
    context.response = context.http_client.post(
        "/api/auth/login",
        json={
            "email": context.user_email,
            "password": "WrongPassword123!",
        },
    )


@when("/api/auth/login is called with valid credentials")
def http_login_valid(context: Context) -> None:
    """Login with valid credentials"""
    context.response = context.http_client.post(
        "/api/auth/login",
        json={
            "email": context.user_email,
            "password": context.user_password,
        },
    )


@then("an access token is returned")
def verify_access_token(context: Context) -> None:
    """Verify JWTResponse payload"""
    body: Final[dict[str, str]] = context.response.json()
    assert body.get("access_token"), "Missing access_token"
    bearer: Final[str] = "Bearer"
    assert body.get("token_type") == bearer, "Invalid token_type"
    context.access_token = body["access_token"]


@when("/api/user is called twice with the access token")
def http_get_user_twice(context: Context) -> None:
    """Fetch /api/user twice to populate and hit cache"""
    _get_cached_user.cache_clear()
    past_seen: Final[datetime] = Instant.now().subtract(seconds=5).to_stdlib()
    User.update(seen_at=past_seen).where(User.email == lower_strip(context.user_email)).execute()
    context.first_user_response = context.http_client.get("/api/user", headers=_auth_headers(context.access_token))
    context.response = context.http_client.get("/api/user", headers=_auth_headers(context.access_token))


@then("user data is cached")
def verify_user_cached(_: Context) -> None:
    """Verify _get_cached_user LRUCache hit"""
    cache: Final[CacheInfo] = _get_cached_user.cache_info()
    assert cache.hits == 1, f"Expected 1 user cache hit, got {cache.hits}"
    assert cache.misses == 1, f"Expected 1 user cache miss, got {cache.misses}"


@then("seen timestamp advances")
def verify_seen_advances(context: Context) -> None:
    """Verify GET /api/user returns previous seen_at and updates it"""
    first_body: Final[dict[str, str]] = context.first_user_response.json()
    second_body: Final[dict[str, str]] = context.response.json()
    assert first_body.get("seen"), "Missing seen timestamp on first /api/user call"
    assert second_body.get("seen"), "Missing seen timestamp on second /api/user call"
    assert second_body["seen"] > first_body["seen"], (
        f"Expected seen timestamp to advance ({first_body['seen']} -> {second_body['seen']})"
    )

    dto: Final[UserDTO] = UserDTO.model_validate(second_body)
    assert str(dto) == repr(dto), "Invalid UserDTO repr"
    assert second_body["email"] in str(dto), "Missing email in UserDTO string"


_AVATAR_SEED: Final[str] = "avatarSeed"
_AVATAR_TYPE: Final[str] = "avatarType"


@when("/api/user/update is called with no fields")
def http_update_user_empty(context: Context) -> None:
    """Call /api/user/update with an empty JSON body"""
    context.response = context.http_client.patch(
        "/api/user/update",
        headers=_auth_headers(context.access_token),
        json={},
    )


@when("/api/user/update is called with a new avatarType")
def http_update_user_avatar_type(context: Context) -> None:
    """Update user avatarType via HTTP"""
    context.new_avatar_type = fake.enum_value(AvatarType).value
    context.response = context.http_client.patch(
        "/api/user/update",
        headers=_auth_headers(context.access_token),
        json={_AVATAR_TYPE: context.new_avatar_type},
    )


@then("updated user avatarType is returned")
def verify_updated_user_avatar_type(context: Context) -> None:
    """Verify updated UserDTO contains new avatarType"""
    body: Final[dict[str, object]] = context.response.json()
    assert body.get(_AVATAR_TYPE) == context.new_avatar_type, (
        f"Expected avatarType {context.new_avatar_type}, got {body.get(_AVATAR_TYPE)}"
    )


@when("/api/user/update is called with a new avatarSeed")
def http_update_user(context: Context) -> None:
    """Update user avatarSeed via HTTP"""
    context.new_avatar_seed = uuid4().hex
    context.response = context.http_client.patch(
        "/api/user/update",
        headers=_auth_headers(context.access_token),
        json={_AVATAR_SEED: context.new_avatar_seed},
    )


@then("updated user avatarSeed is returned")
def verify_updated_user(context: Context) -> None:
    """Verify updated UserDTO contains new avatarSeed"""
    body: Final[dict[str, str]] = context.response.json()
    assert body.get(_AVATAR_SEED) == context.new_avatar_seed, (
        f"Expected avatarSeed {context.new_avatar_seed}, got {body.get(_AVATAR_SEED)}"
    )


@when("/api/user/update is called to clear avatarSeed")
def http_clear_user_avatar_seed(context: Context) -> None:
    """Clear user avatarSeed via HTTP"""
    context.response = context.http_client.patch(
        "/api/user/update",
        headers=_auth_headers(context.access_token),
        json={_AVATAR_SEED: None},
    )


@then("cleared user avatarSeed is returned")
def verify_cleared_user(context: Context) -> None:
    """Verify updated UserDTO returns null avatarSeed"""
    body: Final[dict[str, object]] = context.response.json()
    assert _AVATAR_SEED in body, "Missing avatarSeed key in UserDTO"
    assert body[_AVATAR_SEED] is None, f"Expected None avatarSeed, got {body[_AVATAR_SEED]}"


@when("/api/user/evict is called with the access token")
def http_evict_user(context: Context) -> None:
    """Evict user from cache"""
    context.response = context.http_client.delete("/api/user/evict", headers=_auth_headers(context.access_token))


@then("user data is not found in cache")
def verify_user_evicted(context: Context) -> None:
    """Verify user UUID was evicted from _get_cached_user cache"""
    user: Final[User | None] = User.get_or_none(User.email == lower_strip(context.user_email))
    assert user is not None, "User missing in DB"
    key: Final[tuple[str]] = _get_cached_user.cache_key(user.user_id)
    assert key not in _get_cached_user.cache, "User was not evicted from cache"


@when("/api/user/update is called after the user is deleted from DB")
def http_update_deleted_user(context: Context) -> None:
    """Populate user cache, delete DB row, and call /api/user/update to hit 404"""
    temp_email: Final[str] = fake.email()
    token: Final[str] = _register_and_get_token(context, temp_email)

    # Populate _get_cached_user so verify_jwt succeeds
    warm = context.http_client.get("/api/user", headers=_auth_headers(token))
    assert warm.status_code == status.HTTP_200_OK

    # Delete user directly from DB while cache still holds the User object
    User.delete().where(User.email == lower_strip(temp_email)).execute()  # pylint: disable=no-value-for-parameter

    context.response = context.http_client.patch(
        "/api/user/update",
        headers=_auth_headers(token),
        json={_AVATAR_SEED: uuid4().hex},
    )


# endregion

# region Forgot and reset password via OTP


@when("/api/auth/forgot is called for an unknown email")
def http_forgot_unknown(context: Context) -> None:
    """Call /api/auth/forgot for unregistered email"""
    context.send_smtp_mock.reset_mock()
    context.response = context.http_client.post("/api/auth/forgot", json={"email": fake.email()})


@then("no OTP email is sent")
def verify_no_otp_sent(context: Context) -> None:
    """Verify SMTP send was not called"""
    assert context.send_smtp_mock.await_count == 0, "Expected no OTP email to be sent"


@when("/api/auth/reset is called for an unknown email")
def http_reset_unknown_email(context: Context) -> None:
    """Call /api/auth/reset for an email with no account"""
    context.response = context.http_client.post(
        "/api/auth/reset",
        json={
            "code": "123456",
            "email": fake.email(),
            "password": fake.password(),
        },
    )


@when("/api/auth/reset is called for a user with no active OTP")
def http_reset_no_active_otp(context: Context) -> None:
    """Call /api/auth/reset when user has not requested an OTP"""
    context.response = context.http_client.post(
        "/api/auth/reset",
        json={
            "code": "123456",
            "email": context.user_email,
            "password": fake.password(),
        },
    )


@when("/api/auth/forgot is called for the registered user")
def http_forgot_registered(context: Context) -> None:
    """Call /api/auth/forgot for existing user"""
    context.send_smtp_mock.reset_mock()
    context.response = context.http_client.post("/api/auth/forgot", json={"email": context.user_email})


@when("/api/auth/forgot is called again for the registered user")
def http_forgot_again(context: Context) -> None:
    """Request a fresh OTP"""
    http_forgot_registered(context)


@then("an OTP email is sent")
def verify_otp_sent(context: Context) -> None:
    """Extract generated OTP from intercepted EmailMessage"""
    assert context.send_smtp_mock.await_count == 1, "Expected SMTP send to be called once"
    message: Final[EmailMessage] = context.send_smtp_mock.await_args.args[0]
    plain_part = message.get_body(preferencelist=("plain",))
    assert plain_part is not None, "Missing plain-text OTP email body"

    match = search(r"\b(\d{6})\b", plain_part.get_content())
    assert match is not None, "Could not find 6-digit OTP in email body"
    context.otp_code = match.group(1)


@when("the OTP is expired and /api/auth/reset is called")
def http_reset_expired_otp(context: Context) -> None:
    """Expire OTP in DB and attempt reset"""
    user: Final[User | None] = User.get_or_none(User.email == lower_strip(context.user_email))
    assert user is not None
    past = ZonedDateTime.now("UTC").subtract(minutes=30).to_stdlib()
    OTP.update(expires=past).where(OTP.user == user).execute()

    context.response = context.http_client.post(
        "/api/auth/reset",
        json={
            "code": context.otp_code,
            "email": context.user_email,
            "password": fake.password(),
        },
    )


@when("/api/auth/reset is called with a wrong OTP 3 times")
def http_reset_wrong_otp(context: Context) -> None:
    """Submit wrong OTP 3 times to trigger lockout"""
    zeros: Final[str] = "000000"
    nines: Final[str] = "999999"
    wrong_code: Final[str] = zeros if context.otp_code != zeros else nines
    for _ in range(3):
        context.response = context.http_client.post(
            "/api/auth/reset",
            json={
                "code": wrong_code,
                "email": context.user_email,
                "password": fake.password(),
            },
        )


@then("the OTP record is locked and deleted")
def verify_otp_deleted(context: Context) -> None:
    """Verify OTP row was deleted after max failed attempts"""
    user: Final[User | None] = User.get_or_none(User.email == lower_strip(context.user_email))
    assert user is not None
    assert OTP.get_or_none(OTP.user == user) is None, "OTP row should be deleted after 3 failed attempts"


@when("/api/auth/reset is called with the valid OTP and new password")
def http_reset_valid_otp(context: Context) -> None:
    """Reset password using valid OTP"""
    context.new_password = fake.password()
    context.response = context.http_client.post(
        "/api/auth/reset",
        json={
            "code": context.otp_code,
            "email": context.user_email,
            "password": context.new_password,
        },
    )


@when("/api/auth/login is called with the new password")
def http_login_new_password(context: Context) -> None:
    """Login with newly reset password"""
    context.response = context.http_client.post(
        "/api/auth/login",
        json={
            "email": context.user_email,
            "password": context.new_password,
        },
    )


@when("/api/auth/forgot is called and SMTP fails")
def http_forgot_smtp_error(context: Context) -> None:
    """Call /api/auth/forgot when SMTP raises an exception in background task"""
    context.send_smtp_mock.reset_mock()
    context.send_smtp_mock.side_effect = RuntimeError("SMTP connection failed")
    try:
        context.response = context.http_client.post("/api/auth/forgot", json={"email": context.user_email})
    finally:
        context.send_smtp_mock.side_effect = None


# endregion

# region Substance CRUD, caching, and isolation


def _register_and_get_token(context: Context, email: str) -> str:
    """Helper to register a user via HTTP and return access_token"""
    res = context.http_client.post(
        "/api/auth/register",
        json={
            "email": email,
            "name": fake.first_name(),
            "password": fake.password(),
        },
    )
    assert res.status_code == status.HTTP_201_CREATED, f"Failed registering helper user: {res.text}"
    return res.json()["access_token"]


@when("/api/substances is called for a user with no substances")
def http_get_empty_substances(context: Context) -> None:
    """Call /api/substances for a user without substances"""
    token: Final[str] = _register_and_get_token(context, fake.email())
    context.response = context.http_client.get("/api/substances", headers=_auth_headers(token))


@then("JSON response is null")
def verify_json_null(context: Context) -> None:
    """Verify JSON response body is null"""
    assert context.response.json() is None, f"Expected null JSON, got: {context.response.text}"


@when("a substance is added via HTTP")
def http_add_substance(context: Context) -> None:
    """Register two users and add a substance for the primary user"""
    context.primary_token = _register_and_get_token(context, fake.email())
    context.other_token = _register_and_get_token(context, fake.email())

    payload: Final[SubstanceDTO] = get_new_substance()
    context.http_payload = payload.model_dump(mode="json", by_alias=True)

    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.primary_token),
        json=context.http_payload,
    )
    if context.response.status_code == status.HTTP_201_CREATED:
        context.created_substance = context.response.json()


@when("/api/substances is called twice for that user")
def http_get_substances_twice(context: Context) -> None:
    """Call /api/substances twice to verify caching"""
    get_substances.cache_clear()
    context.http_client.get("/api/substances", headers=_auth_headers(context.primary_token))
    context.response = context.http_client.get("/api/substances", headers=_auth_headers(context.primary_token))


@then("substances are returned and cached")
def verify_substances_cached(_: Context) -> None:
    """Verify get_substances LRUCache hit"""
    cache: Final[CacheInfo] = get_substances.cache_info()
    assert cache.hits == 1, f"Expected 1 substance cache hit, got {cache.hits}"
    assert cache.misses == 1, f"Expected 1 substance cache miss, got {cache.misses}"


@then("initial active streak is returned")
def verify_initial_streak(context: Context) -> None:
    """Verify newly created substance has one active streak"""
    streaks: Final[list[dict[str, object]]] = context.created_substance.get("streaks", [])
    assert len(streaks) == 1, f"Expected 1 initial streak, got {len(streaks)}"
    assert streaks[0]["startDate"] is not None, "Missing startDate on initial streak"
    assert streaks[0]["endDate"] is None, "Initial streak should have null endDate"


@when("the substance is updated via HTTP")
def http_update_substance(context: Context) -> None:
    """Update created substance settings"""
    substance_id: Final[int] = context.created_substance["id"]
    context.new_substance_name = f"{fake.word()}_{uuid4().hex[:6]}"
    updated_payload: Final[dict[str, object]] = {
        **context.http_payload,
        "name": context.new_substance_name,
    }
    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}",
        headers=_auth_headers(context.primary_token),
        json=updated_payload,
    )


@then("updated substance is returned")
def verify_updated_substance(context: Context) -> None:
    """Verify substance update response"""
    body: Final[dict[str, object]] = context.response.json()
    assert body["name"] == context.new_substance_name, "Substance name did not update"
    context.created_substance = body


@when("the substance is reset via HTTP")
def http_reset_substance(context: Context) -> None:
    """Reset created substance streak"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.patch(
        f"/api/substances/reset/{substance_id}",
        headers=_auth_headers(context.primary_token),
    )


@then("a new active streak is started")
def verify_substance_reset(context: Context) -> None:
    """Verify old streak ended and a new active streak started"""
    body: Final = context.response.json()
    dto: Final[SubstanceDTO] = SubstanceDTO.model_validate(body)
    num_streaks: Final[int] = 2
    assert len(dto.streaks) == num_streaks, f"Expected 2 streaks after reset, got {len(dto.streaks)}"
    assert dto.streaks[0].end_date is None, "Newest streak should be active (endDate=None)"
    assert dto.streaks[1].end_date is not None, "Previous streak should be closed (endDate set)"
    context.created_substance = body


@when("the streak dates are updated via HTTP")
def http_update_streak(context: Context) -> None:
    """Backdate active streak startDate"""
    dto: Final[SubstanceDTO] = SubstanceDTO.model_validate(context.created_substance)
    assert dto.id is not None
    context.updated_start_date = fake.date_time().isoformat()
    context.response = context.http_client.patch(
        f"/api/substances/update/{dto.id}/streak",
        headers=_auth_headers(context.primary_token),
        json={"startDate": context.updated_start_date},
    )


@then("updated streak dates are returned")
def verify_updated_streak(context: Context) -> None:
    """Verify updated streak startDate is returned"""
    body: Final = context.response.json()
    dto: Final[SubstanceDTO] = SubstanceDTO.model_validate(body)
    assert dto.streaks[0].start_date is not None, "Missing updated startDate"
    assert dto.streaks[0].end_date is None, "Active streak endDate should remain null"
    assert body["streaks"][0]["startDate"] != context.created_substance["streaks"][0]["startDate"], (
        "Streak startDate did not update"
    )
    context.created_substance = body


@when("the substance is deleted via HTTP")
def http_delete_substance(context: Context) -> None:
    """Delete created substance"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.delete(
        f"/api/substances/delete/{substance_id}",
        headers=_auth_headers(context.primary_token),
    )


@then("substance is deleted")
def verify_substance_deleted(context: Context) -> None:
    """Verify substance and its streaks were removed from DB"""
    substance_id: Final[int] = context.created_substance["id"]
    assert Substance.get_or_none(Substance.id == substance_id) is None, "Substance was not deleted"
    assert Streak.get_or_none(Streak.substance == substance_id) is None, "Cascade delete failed for streaks"


@when("the same substance name is added again for the same user via HTTP")
def http_add_duplicate_substance(context: Context) -> None:
    """Attempt duplicate substance name for same user"""
    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.primary_token),
        json=context.http_payload,
    )


@when("a second substance is updated to match the first substance name via HTTP")
def http_update_duplicate_substance(context: Context) -> None:
    """Add a second substance and attempt updating its name to collide with the first"""
    second_dto: Final[SubstanceDTO] = get_new_substance()
    second_payload: Final[dict[str, object]] = {
        **second_dto.model_dump(mode="json", by_alias=True),
        "name": f"{second_dto.name}_{uuid4().hex[:6]}",
    }
    created = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.primary_token),
        json=second_payload,
    )
    assert created.status_code == status.HTTP_201_CREATED, created.text
    second_id: Final[int] = created.json()["id"]

    context.response = context.http_client.patch(
        f"/api/substances/update/{second_id}",
        headers=_auth_headers(context.primary_token),
        json={**second_payload, "name": context.http_payload["name"]},
    )


@when("the same substance name is added for another user via HTTP")
def http_add_same_name_other_user(context: Context) -> None:
    """Add substance with same name for a different user"""
    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.other_token),
        json=context.http_payload,
    )


@when("a streak with a future date is updated via HTTP")
def http_update_streak_future_date(context: Context) -> None:
    """Attempt updating streak with a future startDate"""
    substance_id: Final[int] = context.created_substance["id"]
    future_iso: Final[str] = Instant.now().add(hours=24).to_stdlib().isoformat()

    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}/streak",
        headers=_auth_headers(context.primary_token),
        json={"startDate": future_iso},
    )


@when("a streak is updated to start before the previous streak endDate via HTTP")
def http_update_streak_before_previous_end(context: Context) -> None:
    """Reset substance, then attempt backdating active streak before previous streak's endDate"""
    substance_id: Final[int] = context.created_substance["id"]
    reset_res = context.http_client.patch(
        f"/api/substances/reset/{substance_id}",
        headers=_auth_headers(context.primary_token),
    )
    assert reset_res.status_code == status.HTTP_200_OK, reset_res.text

    earlier_iso: Final[str] = Instant.now().subtract(days=7).to_stdlib().isoformat()
    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}/streak",
        headers=_auth_headers(context.primary_token),
        json={"startDate": earlier_iso},
    )


@when("another user updates the created substance via HTTP")
def http_other_user_update(context: Context) -> None:
    """Attempt PATCH on another user's substance"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}",
        headers=_auth_headers(context.other_token),
        json=context.http_payload,
    )


@when("another user resets the created substance via HTTP")
def http_other_user_reset(context: Context) -> None:
    """Attempt PATCH reset on another user's substance"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.patch(
        f"/api/substances/reset/{substance_id}",
        headers=_auth_headers(context.other_token),
    )


@when("another user updates the created substance streak via HTTP")
def http_other_user_update_streak(context: Context) -> None:
    """Attempt PATCH streak on another user's substance"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}/streak",
        headers=_auth_headers(context.other_token),
        json={"startDate": fake.date_time().isoformat()},
    )


@when("another user deletes the created substance via HTTP")
def http_other_user_delete(context: Context) -> None:
    """Attempt DELETE on another user's substance"""
    substance_id: Final[int] = context.created_substance["id"]
    context.response = context.http_client.delete(
        f"/api/substances/delete/{substance_id}",
        headers=_auth_headers(context.other_token),
    )


@when("a streak is updated when no active streak exists via HTTP")
def http_update_missing_active_streak(context: Context) -> None:
    """Close active streak in DB and attempt PATCH streak to hit 404"""
    substance_id: Final[int] = context.created_substance["id"]
    past_end: Final[datetime] = Instant.now().subtract(minutes=5).to_stdlib()
    Streak.update(end_date=past_end).where(
        Streak.substance == substance_id,
    ).execute()

    context.response = context.http_client.patch(
        f"/api/substances/update/{substance_id}/streak",
        headers=_auth_headers(context.primary_token),
        json={"startDate": Instant.now().subtract(minutes=1).to_stdlib().isoformat()},
    )


@when("a user with an outdated password hash logs in via HTTP")
def http_login_needs_rehash(context: Context) -> None:
    """Log in user whose password hash requires rehashing"""
    weak_hasher: Final[PasswordHasher] = PasswordHasher(time_cost=1, memory_cost=8192, parallelism=1)
    pw: Final[str] = "ValidPass123!"
    email: Final[str] = f"rehash_{uuid4().hex[:8]}@example.com"

    user: Final[User] = User.create(
        email=email,
        name="Rehash User",
        password=weak_hasher.hash(pw),
    )
    context.rehash_user_id = user.user_id
    context.old_password_hash = user.password

    context.response = context.http_client.post(
        "/api/auth/login",
        json={"email": email, "password": pw},
    )


@then("the user's password hash is upgraded in the database")
def verify_password_rehashed(context: Context) -> None:
    """Verify PH.check_needs_rehash upgraded the stored hash"""
    refreshed: Final[User] = User.get(User.user_id == context.rehash_user_id)
    assert refreshed.password != context.old_password_hash, "Password hash was not upgraded"


@when("a race-condition IntegrityError occurs during registration via HTTP")
def http_register_integrity_race(context: Context) -> None:
    """Simulate concurrent duplicate registration hitting IntegrityError on User.create"""
    with patch.object(User, "create", side_effect=IntegrityError("UNIQUE constraint failed: user.email")):
        context.response = context.http_client.post(
            "/api/auth/register",
            json={
                "email": f"race_{uuid4().hex[:8]}@example.com",
                "name": "Race User",
                "password": "ValidPass123!",
            },
        )


# endregion
