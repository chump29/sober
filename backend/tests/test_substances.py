"""Tests for substance CRUD, streak management, caching, and user isolation"""

from typing import TYPE_CHECKING, Final
from uuid import uuid4

import pytest
from fastapi import status
from sqlalchemy import select, update
from whenever import Instant

from api import _SUBSTANCES_CACHE, _SUBSTANCES_LOCK
from db import Streak, Substance
from dto import SubstanceDTO
from tests.conftest import auth_headers, make_substance_dto
from tests.fake import fake

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncSession


async def _register_user(client: AsyncClient) -> dict[str, str]:
    """Register a randomized user and return Bearer headers"""
    res = await client.post(
        "/api/auth/register",
        json={
            "email": fake.email(),
            "name": fake.first_name(),
            "password": fake.password(),
        },
    )
    assert res.status_code == status.HTTP_201_CREATED
    return auth_headers(res.json()["access_token"])


async def _add_substance(client: AsyncClient, headers: dict[str, str]) -> tuple[dict[str, object], SubstanceDTO]:
    """Create a randomized substance and return (payload, SubstanceDTO)"""
    payload = make_substance_dto().model_dump(mode="json", by_alias=True)
    res = await client.post("/api/substances/add", headers=headers, json=payload)
    assert res.status_code == status.HTTP_201_CREATED
    dto = SubstanceDTO.model_validate(res.json())
    assert dto.id is not None
    return payload, dto


@pytest.mark.anyio
async def test_substance_crud_and_caching(client: AsyncClient, db_session: AsyncSession) -> None:
    """Verify empty list, add, cache population, update, and cascade delete"""
    headers = await _register_user(client)

    empty_res = await client.get("/api/substances", headers=headers)
    assert empty_res.status_code == status.HTTP_200_OK
    assert empty_res.json() is None

    payload, created = await _add_substance(client, headers)
    assert created.id is not None
    assert len(created.streaks) == 1
    assert created.streaks[0].end_date is None

    # Fetch twice -> populates cache
    assert (await client.get("/api/substances", headers=headers)).status_code == status.HTTP_200_OK
    assert (await client.get("/api/substances", headers=headers)).status_code == status.HTTP_200_OK
    with _SUBSTANCES_LOCK:
        assert len(_SUBSTANCES_CACHE) == 1

    # Update substance
    new_name = f"{fake.word()}_{uuid4().hex[:6]}"
    upd_res = await client.patch(
        f"/api/substances/update/{created.id}",
        headers=headers,
        json={**payload, "name": new_name},
    )
    assert upd_res.status_code == status.HTTP_200_OK
    assert upd_res.json()["name"] == new_name

    # Delete substance -> cascades to streaks
    del_res = await client.delete(f"/api/substances/delete/{created.id}", headers=headers)
    assert del_res.status_code == status.HTTP_200_OK
    assert await db_session.scalar(select(Substance).where(Substance.id == created.id)) is None
    assert await db_session.scalar(select(Streak).where(Streak.substance_id == created.id)) is None


@pytest.mark.anyio
async def test_streak_backdate_and_reset(client: AsyncClient) -> None:
    """Verify updating streak startDate and resetting active streak"""
    headers = await _register_user(client)
    _, created = await _add_substance(client, headers)
    assert created.id is not None

    # Backdate active streak startDate
    streak_res = await client.patch(
        f"/api/substances/update/{created.id}/streak",
        headers=headers,
        json={"startDate": fake.date_time().isoformat()},
    )
    assert streak_res.status_code == status.HTTP_200_OK
    updated_dto = SubstanceDTO.model_validate(streak_res.json())
    assert updated_dto.streaks[0].start_date != created.streaks[0].start_date

    # Reset substance -> closes old streak and starts new active streak
    reset_res = await client.patch(f"/api/substances/reset/{created.id}", headers=headers)
    assert reset_res.status_code == status.HTTP_200_OK
    reset_dto = SubstanceDTO.model_validate(reset_res.json())
    expected_streaks: Final[int] = 2
    assert len(reset_dto.streaks) == expected_streaks
    assert reset_dto.streaks[0].end_date is None
    assert reset_dto.streaks[1].end_date is not None


@pytest.mark.anyio
async def test_substance_uniqueness_and_user_isolation(client: AsyncClient) -> None:
    """Verify per-user unique substance names and cross-user 404 isolation"""
    primary_headers = await _register_user(client)
    other_headers = await _register_user(client)

    payload, created = await _add_substance(client, primary_headers)
    assert created.id is not None

    # Duplicate name for same user -> 409
    dup_add = await client.post("/api/substances/add", headers=primary_headers, json=payload)
    assert dup_add.status_code == status.HTTP_409_CONFLICT

    # Second substance updated to collide with first -> 409
    second_payload = {
        **make_substance_dto().model_dump(mode="json", by_alias=True),
        "name": f"{fake.word()}_{uuid4().hex[:6]}",
    }
    second_res = await client.post("/api/substances/add", headers=primary_headers, json=second_payload)
    assert second_res.status_code == status.HTTP_201_CREATED
    second_id: int = second_res.json()["id"]

    dup_upd = await client.patch(
        f"/api/substances/update/{second_id}",
        headers=primary_headers,
        json={**second_payload, "name": payload["name"]},
    )
    assert dup_upd.status_code == status.HTTP_409_CONFLICT

    # Same name for different user -> 201
    other_add = await client.post("/api/substances/add", headers=other_headers, json=payload)
    assert other_add.status_code == status.HTTP_201_CREATED

    # Cross-user isolation -> 404 on update, reset, streak update, and delete
    assert (
        await client.patch(f"/api/substances/update/{created.id}", headers=other_headers, json=payload)
    ).status_code == status.HTTP_404_NOT_FOUND
    assert (
        await client.patch(f"/api/substances/reset/{created.id}", headers=other_headers)
    ).status_code == status.HTTP_404_NOT_FOUND
    assert (
        await client.patch(
            f"/api/substances/update/{created.id}/streak",
            headers=other_headers,
            json={"startDate": fake.date_time().isoformat()},
        )
    ).status_code == status.HTTP_404_NOT_FOUND
    assert (
        await client.delete(f"/api/substances/delete/{created.id}", headers=other_headers)
    ).status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.anyio
async def test_streak_date_validation_and_missing_active(client: AsyncClient, db_session: AsyncSession) -> None:
    """Verify future streak rejection, previous streak overlap rejection, and missing active streak 404"""
    headers = await _register_user(client)
    _, created = await _add_substance(client, headers)
    assert created.id is not None

    # Future streak date -> 422
    future_iso = Instant.now().add(hours=24).to_stdlib().isoformat()
    future_res = await client.patch(
        f"/api/substances/update/{created.id}/streak",
        headers=headers,
        json={"startDate": future_iso},
    )
    assert future_res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT

    # Reset substance, then backdate startDate before previous streak's endDate -> 400
    assert (
        await client.patch(f"/api/substances/reset/{created.id}", headers=headers)
    ).status_code == status.HTTP_200_OK
    earlier_iso = Instant.now().subtract(days=7, days_assumed_24h_ok=True).to_stdlib().isoformat()
    before_end_res = await client.patch(
        f"/api/substances/update/{created.id}/streak",
        headers=headers,
        json={"startDate": earlier_iso},
    )
    assert before_end_res.status_code == status.HTTP_400_BAD_REQUEST

    # Close active streak directly in DB -> updating streak returns 404
    past_end = Instant.now().subtract(minutes=5).to_stdlib()
    await db_session.execute(update(Streak).where(Streak.substance_id == created.id).values(end_date=past_end))
    await db_session.commit()

    no_active_res = await client.patch(
        f"/api/substances/update/{created.id}/streak",
        headers=headers,
        json={"startDate": Instant.now().subtract(minutes=1).to_stdlib().isoformat()},
    )
    assert no_active_res.status_code == status.HTTP_404_NOT_FOUND
