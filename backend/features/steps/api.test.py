#!.venv/bin/python

# pylint: disable=not-callable

"""CRUD and Auth tests"""

from asyncio import run as run_async
from typing import TYPE_CHECKING, Final
from uuid import uuid4

from behave import given, then, when
from box import Box
from environment import get_new_substance
from fake import fake
from fastapi import status
from loadfig import pyproject as load_pyproject
from whenever import Instant

# pylint: disable=import-private-name
from api import (
    OTP,
    Substance,
    SubstanceDTO,
    User,
    UserDTO,
    _create_jwt,
    _get_user,
    get_favicon,
    get_substances,
    get_version,
)
from env import env

if TYPE_CHECKING:
    from behave.runner import Context
    from cachetools import CacheInfo


def _auth_headers(token: str) -> dict[str, str]:
    """Return Bearer headers"""
    return {"Authorization": f"Bearer {token}"}


# region Stringify a SubstanceDTO


@given("that a SubstanceDTO should stringify")
def stringify_substance_dto(_: Context) -> None:
    """Stringify a SubstanceDTO"""


@when("a SubstanceDTO is output")
def output_substance_dto(context: Context) -> None:
    """Output a SubstanceDTO"""
    dto: Final[SubstanceDTO] = get_new_substance()
    context.substance_dto = str(dto)
    assert repr(dto) == context.substance_dto, "Invalid SubstanceDTO repr"


@then("SubstanceDTO should be a string")
def substance_dto_string(context: Context) -> None:
    """SubstanceDTO should be a string"""
    assert context.substance_dto, "Invalid SubstanceDTO string"
    assert isinstance(context.substance_dto, str), "Invalid SubstanceDTO type"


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


@when("/api/user is called with a token for a nonexistent user")
def http_user_missing_sub(context: Context) -> None:
    """Call /api/user with valid JWT for missing user UUID"""
    token: Final[str] = _create_jwt(uuid4().hex)
    context.response = context.http_client.get("/api/user", headers=_auth_headers(token))


@then("HTTP status {code:d} is returned")
def verify_http_status(context: Context, code: int) -> None:
    """Verify HTTP response status code"""
    assert context.response.status_code == code, (
        f"Expected HTTP {code}, got {context.response.status_code}: {context.response.text}"
    )


# endregion

# region Register, login, fetch, and evict user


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
    _get_user.cache_clear()
    context.first_user_response = context.http_client.get("/api/user", headers=_auth_headers(context.access_token))
    context.response = context.http_client.get("/api/user", headers=_auth_headers(context.access_token))


@then("user data is cached")
def verify_user_cached(_: Context) -> None:
    """Verify _get_user LRUCache hit"""
    cache: Final[CacheInfo] = _get_user.cache_info()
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


@when("/api/user/evict is called with the access token")
def http_evict_user(context: Context) -> None:
    """Evict user from cache"""
    context.response = context.http_client.delete("/api/user/evict", headers=_auth_headers(context.access_token))


@then("user data is not found in cache")
def verify_user_evicted(context: Context) -> None:
    """Verify user UUID was evicted from _get_user cache"""
    user: Final[User | None] = User.get_or_none(User.email == context.user_email.lower().strip())
    assert user is not None, "User missing in DB"
    key: Final[tuple[str]] = _get_user.cache_key(user.user)
    assert key not in _get_user.cache, "User was not evicted from cache"


# endregion

# region Forgot and reset password via OTP


@when("/api/auth/forgot is called for an unknown email")
def http_forgot_unknown(context: Context) -> None:
    """Call /api/auth/forgot for unregistered email"""
    context.send_otp_mock.reset_mock()
    context.response = context.http_client.post("/api/auth/forgot", json={"email": fake.email()})


@then("no OTP email is sent")
def verify_no_otp_sent(context: Context) -> None:
    """Verify _send_otp was not called"""
    assert context.send_otp_mock.await_count == 0, "Expected no OTP email to be sent"


@when("/api/auth/forgot is called for the registered user")
def http_forgot_registered(context: Context) -> None:
    """Call /api/auth/forgot for existing user"""
    context.send_otp_mock.reset_mock()
    context.response = context.http_client.post("/api/auth/forgot", json={"email": context.user_email})


@when("/api/auth/forgot is called again for the registered user")
def http_forgot_again(context: Context) -> None:
    """Request a fresh OTP"""
    http_forgot_registered(context)


@then("an OTP email is sent")
def verify_otp_sent(context: Context) -> None:
    """Capture generated OTP from mocked _send_otp"""
    assert context.send_otp_mock.await_count == 1, "Expected _send_otp to be called once"
    kwargs: Final[dict[str, str]] = context.send_otp_mock.await_args.kwargs
    context.otp_code = kwargs["code"]
    otp_len: Final[int] = 6
    assert len(context.otp_code) == otp_len, f"Invalid OTP: {context.otp_code}"
    assert context.otp_code.isdigit(), f"Invalid OTP: {context.otp_code}"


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
    user: Final[User | None] = User.get_or_none(User.email == context.user_email.lower().strip())
    assert user is not None
    assert OTP.get_or_none(OTP.user_id == user.user) is None, "OTP row should be deleted after 3 failed attempts"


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


# endregion

# region Substance CRUD, caching, and isolation


def _register_and_get_token(context: Context, email: str) -> str:
    """Helper to register a user via HTTP and return access_token"""
    res = context.http_client.post(
        "/api/auth/register",
        json={"email": email, "name": fake.first_name(), "password": fake.password()},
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


@when("the substance is updated via HTTP")
def http_update_substance(context: Context) -> None:
    """Update created substance"""
    pk: Final[int] = context.created_substance["id"]
    context.old_date = context.created_substance["date"]
    updated_payload: Final[dict[str, object]] = {
        **context.http_payload,
        "date": fake.date_time().isoformat(),
    }
    context.response = context.http_client.put(
        f"/api/substances/update/{pk}",
        headers=_auth_headers(context.primary_token),
        json=updated_payload,
    )


@then("updated substance is returned")
def verify_updated_substance(context: Context) -> None:
    """Verify substance update response"""
    body: Final[dict[str, object]] = context.response.json()
    assert body["date"] != context.old_date, "Substance date did not update"


@when("the substance is deleted via HTTP")
def http_delete_substance(context: Context) -> None:
    """Delete created substance"""
    pk: Final[int] = context.created_substance["id"]
    context.response = context.http_client.delete(
        f"/api/substances/delete/{pk}",
        headers=_auth_headers(context.primary_token),
    )


@then("substance is deleted")
def verify_substance_deleted(context: Context) -> None:
    """Verify substance was removed from DB"""
    pk: Final[int] = context.created_substance["id"]
    assert Substance.get_or_none(Substance.id == pk) is None, "Substance was not deleted"


@when("the same substance name is added again for the same user via HTTP")
def http_add_duplicate_substance(context: Context) -> None:
    """Attempt duplicate substance name for same user"""
    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.primary_token),
        json=context.http_payload,
    )


@when("the same substance name is added for another user via HTTP")
def http_add_same_name_other_user(context: Context) -> None:
    """Add substance with same name for a different user"""
    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.other_token),
        json=context.http_payload,
    )


@when("a substance with a future date is added via HTTP")
def http_add_future_substance(context: Context) -> None:
    """Attempt adding substance with future date"""
    future_payload: Final[dict[str, object]] = {
        **context.http_payload,
        "date": Instant.now().add(hours=24).to_stdlib().isoformat(),
        "name": fake.word(),
    }
    context.response = context.http_client.post(
        "/api/substances/add",
        headers=_auth_headers(context.primary_token),
        json=future_payload,
    )


@when("another user updates the created substance via HTTP")
def http_other_user_update(context: Context) -> None:
    """Attempt PUT on another user's substance"""
    pk: Final[int] = context.created_substance["id"]
    context.response = context.http_client.put(
        f"/api/substances/update/{pk}",
        headers=_auth_headers(context.other_token),
        json=context.http_payload,
    )


@when("another user deletes the created substance via HTTP")
def http_other_user_delete(context: Context) -> None:
    """Attempt DELETE on another user's substance"""
    pk: Final[int] = context.created_substance["id"]
    context.response = context.http_client.delete(
        f"/api/substances/delete/{pk}",
        headers=_auth_headers(context.other_token),
    )


# endregion
