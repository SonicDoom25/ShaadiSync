"""End-to-end REST API tests covering auth, ownership, optimization, reoptimization, and stale plan rejection."""

from __future__ import annotations

import asyncio
import os
import time
from pathlib import Path

import httpx
import pytest


class SyncASGITestClient:
    """Thread-deadlock-free synchronous wrapper over httpx.ASGITransport."""

    def __init__(self, app) -> None:
        self._app = app

    def _request(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def _do() -> httpx.Response:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=self._app),
                base_url="http://testserver",
            ) as client:
                return await client.request(method, url, **kwargs)

        return asyncio.run(_do())

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self._request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self._request("POST", url, **kwargs)

    def patch(self, url: str, **kwargs) -> httpx.Response:
        return self._request("PATCH", url, **kwargs)

    def put(self, url: str, **kwargs) -> httpx.Response:
        return self._request("PUT", url, **kwargs)

    def delete(self, url: str, **kwargs) -> httpx.Response:
        return self._request("DELETE", url, **kwargs)


@pytest.fixture()
def client(tmp_path: Path) -> SyncASGITestClient:
    db_file = tmp_path / "test_shaadisync.db"
    os.environ["DATABASE_BACKEND"] = "sqlite"
    os.environ["SQLITE_DB_PATH"] = str(db_file)
    os.environ["AUTH_MODE"] = "demo"

    from app.config import get_settings
    from app.repositories import get_repository

    get_settings.cache_clear()
    get_repository.cache_clear()

    from app.main import app

    yield SyncASGITestClient(app)

    get_settings.cache_clear()
    get_repository.cache_clear()


def _poll_job(client: SyncASGITestClient, headers: dict, wedding_id: str, job_id: str) -> dict:
    for _ in range(120):
        resp = client.get(f"/api/v1/weddings/{wedding_id}/jobs/{job_id}", headers=headers)
        assert resp.status_code == 200
        job = resp.json()
        if job["status"] in ("completed", "failed"):
            return job
        time.sleep(0.1)
    raise AssertionError("Optimization job did not finish in time")


def test_health_check(client: SyncASGITestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"


def test_auth_and_wedding_ownership_isolation(client: SyncASGITestClient) -> None:
    r1 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Planner A",
            "email": "plannera@example.com",
            "password": "password123",
        },
    )
    assert r1.status_code == 201
    token_a = r1.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    r2 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Planner B",
            "email": "plannerb@example.com",
            "password": "password123",
        },
    )
    assert r2.status_code == 201
    token_b = r2.json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    assert client.get("/api/v1/weddings").status_code == 401

    w_resp = client.post(
        "/api/v1/weddings",
        headers=headers_a,
        json={
            "wedding_name": "Rohan & Priya",
            "bride_name": "Priya",
            "groom_name": "Rohan",
            "event_date": "2026-12-20",
            "venue_name": "Taj Palace",
            "expected_guests": 50,
            "table_count": 6,
            "seats_per_table": 10,
        },
    )
    assert w_resp.status_code == 201
    wedding_id = w_resp.json()["wedding_id"]

    assert client.get(f"/api/v1/weddings/{wedding_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/weddings/{wedding_id}/guests", headers=headers_b).status_code == 403


def test_full_user_journey_and_stale_plan_rejection(client: SyncASGITestClient) -> None:
    auth = client.post("/api/v1/auth/demo")
    assert auth.status_code == 200
    headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}

    w_resp = client.post(
        "/api/v1/weddings",
        headers=headers,
        json={
            "wedding_name": "Winter Test Wedding",
            "bride_name": "Ananya",
            "groom_name": "Kabir",
            "event_date": "2026-12-20",
            "venue_name": "Udaipur Courtyard",
            "expected_guests": 12,
            "table_count": 4,
            "seats_per_table": 4,
        },
    )
    assert w_resp.status_code == 201
    wid = w_resp.json()["wedding_id"]

    guests_payload = {
        "guests": [
            {
                "guest_id": "G1",
                "full_name": "Dadi Ji",
                "family_id": "F1",
                "family_name": "Sharma",
                "age_category": "senior",
                "rsvp_status": "confirmed",
                "warm_seating_required": True,
                "wheelchair_required": True,
            },
            {
                "guest_id": "G2",
                "full_name": "Rajesh",
                "family_id": "F1",
                "family_name": "Sharma",
                "age_category": "adult",
                "rsvp_status": "confirmed",
            },
            {
                "guest_id": "G3",
                "full_name": "Suresh",
                "family_id": "F2",
                "family_name": "Kapoor",
                "age_category": "adult",
                "rsvp_status": "confirmed",
            },
            {
                "guest_id": "G4",
                "full_name": "Late Cousin",
                "family_id": "F2",
                "family_name": "Kapoor",
                "age_category": "adult",
                "rsvp_status": "pending",
            },
        ]
    }
    imp = client.post(f"/api/v1/weddings/{wid}/guests/bulk", headers=headers, json=guests_payload)
    assert imp.status_code == 201

    upd_t2 = client.patch(
        f"/api/v1/weddings/{wid}/tables/T02",
        headers=headers,
        json={"zone": "warm", "is_accessible": True, "wheelchair_capacity": 2},
    )
    assert upd_t2.status_code == 200

    rule_resp = client.post(
        f"/api/v1/weddings/{wid}/constraints",
        headers=headers,
        json={
            "rule_type": "keep_apart",
            "guest_ids": ["G2", "G3"],
            "is_mandatory": True,
            "description": "Keep Rajesh and Suresh apart",
        },
    )
    assert rule_resp.status_code == 201

    gen = client.post(f"/api/v1/weddings/{wid}/seating/generate", headers=headers, json={})
    assert gen.status_code == 202
    job1 = _poll_job(client, headers, wid, gen.json()["job_id"])
    assert job1["status"] == "completed"
    plan1_id = job1["plan_id"]

    pub1 = client.post(f"/api/v1/weddings/{wid}/seating/plans/{plan1_id}/publish", headers=headers)
    assert pub1.status_code == 200
    assert pub1.json()["publication_status"] == "published"

    gen_stale = client.post(f"/api/v1/weddings/{wid}/seating/generate", headers=headers, json={})
    job_stale = _poll_job(client, headers, wid, gen_stale.json()["job_id"])
    stale_plan_id = job_stale["plan_id"]

    confirm_g4 = client.patch(
        f"/api/v1/weddings/{wid}/guests/G4",
        headers=headers,
        json={"rsvp_status": "confirmed"},
    )
    assert confirm_g4.status_code == 200

    stale_pub = client.post(
        f"/api/v1/weddings/{wid}/seating/plans/{stale_plan_id}/publish",
        headers=headers,
    )
    assert stale_pub.status_code == 409

    reopt = client.post(f"/api/v1/weddings/{wid}/seating/reoptimize", headers=headers, json={})
    assert reopt.status_code == 202
    job2 = _poll_job(client, headers, wid, reopt.json()["job_id"])
    assert job2["status"] == "completed"
    plan2_id = job2["plan_id"]

    pub2 = client.post(f"/api/v1/weddings/{wid}/seating/plans/{plan2_id}/publish", headers=headers)
    assert pub2.status_code == 200
    assignments = {a["guest_id"]: a["table_id"] for a in pub2.json()["assignments"]}
    assert "G4" in assignments
    assert assignments["G2"] != assignments["G3"]

    bad_manual = client.patch(
        f"/api/v1/weddings/{wid}/seating/assignments",
        headers=headers,
        json={"updates": [{"guest_id": "G3", "table_id": assignments["G2"], "is_locked": True}]},
    )
    assert bad_manual.status_code == 422

    rep = client.get(f"/api/v1/weddings/{wid}/reports", headers=headers)
    assert rep.status_code == 200
    assert rep.json()["summary"]["assigned_guests"] == 4

    csv_resp = client.get(f"/api/v1/weddings/{wid}/reports/csv", headers=headers)
    assert csv_resp.status_code == 200
    assert "Dadi Ji" in csv_resp.text


def test_guest_portal_isolation_and_templates_and_validate_move(client: SyncASGITestClient) -> None:
    auth = client.post("/api/v1/auth/demo")
    headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}

    w_resp = client.post(
        "/api/v1/weddings",
        headers=headers,
        json={
            "wedding_name": "Meera & Aarav",
            "bride_name": "Meera",
            "groom_name": "Aarav",
            "event_date": "2026-12-20",
            "venue_name": "Palace Courtyard",
            "expected_guests": 40,
            "table_count": 12,
            "seats_per_table": 8,
        },
    )
    assert w_resp.status_code == 201
    wid = w_resp.json()["wedding_id"]

    # Apply one of the 6 layout templates
    tpl = client.post(
        f"/api/v1/weddings/{wid}/venue/apply-template",
        headers=headers,
        json={"template_id": "horseshoe", "table_count": 12, "seats_per_table": 8},
    )
    assert tpl.status_code == 200
    assert tpl.json()["template_id"] == "horseshoe"
    assert len(tpl.json()["tables"]) == 12

    # Import guests with invitation codes
    imp = client.post(
        f"/api/v1/weddings/{wid}/guests/bulk",
        headers=headers,
        json={
            "guests": [
                {
                    "guest_id": "G10",
                    "full_name": "Rani Sharma",
                    "family_id": "F10",
                    "family_name": "Sharma Family",
                    "age_category": "senior",
                    "rsvp_status": "confirmed",
                    "warm_seating_required": True,
                    "phone_number": "9811110010",
                    "invitation_code": "SH-G10",
                    "party_limit": 2,
                },
                {
                    "guest_id": "G11",
                    "full_name": "Karan Sharma",
                    "family_id": "F10",
                    "family_name": "Sharma Family",
                    "age_category": "adult",
                    "rsvp_status": "pending",
                    "invitation_code": "SH-G11",
                },
                {
                    "guest_id": "G12",
                    "full_name": "Vikram Mehta",
                    "family_id": "F11",
                    "family_name": "Mehta Family",
                    "age_category": "adult",
                    "rsvp_status": "confirmed",
                    "invitation_code": "SH-G12",
                },
            ]
        },
    )
    assert imp.status_code == 201

    # Add conflict between G10 and G12
    client.post(
        f"/api/v1/weddings/{wid}/constraints",
        headers=headers,
        json={"rule_type": "keep_apart", "guest_ids": ["G10", "G12"], "is_mandatory": True},
    )

    gen = client.post(f"/api/v1/weddings/{wid}/seating/generate", headers=headers, json={})
    job = _poll_job(client, headers, wid, gen.json()["job_id"])
    assert job["status"] == "completed"
    plan = client.post(
        f"/api/v1/weddings/{wid}/seating/plans/{job['plan_id']}/publish",
        headers=headers,
    ).json()
    assign = {a["guest_id"]: a["table_id"] for a in plan["assignments"]}

    # Validate invalid move (G12 onto G10's table -> conflict!)
    bad_val = client.post(
        f"/api/v1/weddings/{wid}/seating/validate-move",
        headers=headers,
        json={"updates": [{"guest_id": "G12", "table_id": assign["G10"], "is_locked": True}]},
    )
    assert bad_val.status_code == 200
    assert bad_val.json()["valid"] is False
    assert len(bad_val.json()["errors"]) >= 1

    # Guest portal verification via phone number (Rani Sharma)
    verify_phone = client.post(
        "/api/v1/guest/verify",
        json={"wedding_id": wid, "phone_number": "+91 98111-10010"},
    )
    assert verify_phone.status_code == 200
    assert verify_phone.json()["profile"]["guest_id"] == "G10"

    # Guest portal verification (Rani Sharma)
    verify = client.post(
        "/api/v1/guest/verify",
        json={"wedding_id": wid, "guest_name": "Rani Sharma", "invitation_code": "SH-G10"},
    )
    assert verify.status_code == 200
    guest_token = verify.json()["access_token"]
    g_headers = {"Authorization": f"Bearer {guest_token}"}

    # Security: guest token MUST be rejected on planner routes (403)
    assert client.get(f"/api/v1/weddings/{wid}/guests", headers=g_headers).status_code == 403
    assert client.get(f"/api/v1/weddings/{wid}", headers=g_headers).status_code == 403

    # Guest can view their own seating & sanitized venue map (no G12 private data)
    g_seat = client.get("/api/v1/guest/me/seating", headers=g_headers)
    assert g_seat.status_code == 200
    assert g_seat.json()["assigned_table_id"] == assign["G10"]
    assert "G12" not in str(g_seat.json())

    # Guest cannot RSVP for someone outside their family
    bad_rsvp = client.post(
        "/api/v1/guest/me/rsvp",
        headers=g_headers,
        json={"rsvp_status": "confirmed", "attending_guest_ids": ["G10", "G12"]},
    )
    assert bad_rsvp.status_code == 403

    # Guest confirms Karan Sharma (same family) via guest portal
    ok_rsvp = client.post(
        "/api/v1/guest/me/rsvp",
        headers=g_headers,
        json={"rsvp_status": "confirmed", "attending_guest_ids": ["G10", "G11"]},
    )
    assert ok_rsvp.status_code == 200
    karan = [m for m in ok_rsvp.json()["family_members"] if m["guest_id"] == "G11"][0]
    assert karan["rsvp_status"] == "confirmed"


def test_demo_wedding_loader_and_dashboard(client: SyncASGITestClient) -> None:
    auth = client.post("/api/v1/auth/demo")
    headers = {"Authorization": f"Bearer {auth.json()['access_token']}"}

    demo_resp = client.post("/api/v1/weddings/demo", headers=headers)
    assert demo_resp.status_code == 201
    wid = demo_resp.json()["wedding_id"]

    dash = client.get(f"/api/v1/weddings/{wid}/dashboard", headers=headers)
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_invited_guests"] == 400
    assert d["total_tables"] == 42
    assert d["total_seating_capacity"] == 420
    assert d["unassigned_confirmed_guests"] == 0
    assert d["active_conflicts"] == 20
