import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.core.clock import get_now
from app.core.config import get_settings
from app.core.db import get_db
from app.core.security import Principal, Role
from app.modules.audit.models import AuditEvent
from app.modules.visits.approvals import host_approve
from app.modules.visits.service import to_out
from tests.conftest import HOST_ONLY, JPEG, RECEPTION


def register(client, body):
    return client.post("/api/reception/visits", json=body, headers=RECEPTION)


HOST = Principal(user_id="E1001", name="Priya Nair", roles=frozenset({Role.HOST}))


def approve(client, vid, host=HOST):
    """The host approves (decision D4). The host portal API is not built yet, so this calls the service
    with the test's database session and clock. Returns the visit as the API would show it."""
    db = client.app.dependency_overrides[get_db]()
    now = client.app.dependency_overrides[get_now]()
    v = host_approve(db, host, now, vid)
    return to_out(v, get_settings(), include_pass_token=True).model_dump(by_alias=True, mode="json")


def check_in(client, headers=RECEPTION, identity="PASS", **body):
    return client.post("/api/reception/check-in", json={"identityCheck": identity, **body}, headers=headers)


def approved_visit(client, walk_in):
    r = register(client, walk_in())
    assert r.status_code == 201, r.text
    v = approve(client, r.json()["id"])
    assert v["status"] == "APPROVED", v
    return v


# ------------------------------------------------------------------ auth


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_requires_sign_in(client):
    r = client.get("/api/reception/summary")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "UNAUTHENTICATED"


def test_host_role_cannot_use_reception(client, seed):
    r = client.get("/api/reception/summary", headers=HOST_ONLY)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN"


def test_dev_auth_refused_in_prod(monkeypatch):
    from app.core.config import Settings

    with pytest.raises(RuntimeError):
        Settings(app_env="prod", auth_mode="dev").validate_for_environment()


# ------------------------------------------------------------------ registration


def test_walk_in_goes_to_host_approval(client, walk_in):
    r = register(client, walk_in())
    assert r.status_code == 201, r.text
    v = r.json()
    assert v["id"].startswith("VR-2026-") and len(v["id"]) == 14
    assert v["status"] == "PENDING_HOST_APPROVAL"
    assert v["channel"] == "RECEPTION"
    assert v["visitor"] == {"name": "Amit Deshpande", "mobile": "9876543210",
                            "email": "amit@example.com", "company": "L&T"}
    assert v["host"] == {"id": "E1001", "name": "Priya Nair", "department": "Planning"}
    assert v["startTime"] == "10:00" and v["endTime"] == "11:30"
    assert v["passToken"] is None and v["hasPhoto"] is True


def test_request_ids_increase(client, walk_in):
    a = register(client, walk_in()).json()["id"]
    b = register(client, walk_in()).json()["id"]
    assert int(b[-6:]) == int(a[-6:]) + 1


def test_walk_in_skips_same_day_notice_but_keeps_hours(client, walk_in):
    # 10:00 start at 10:00 now would fail the 60-minute notice rule for a pre-registration.
    assert register(client, walk_in()).status_code == 201
    r = register(client, walk_in(startTime="18:30", endTime="19:00"))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "POLICY_VIOLATION"
    assert "startTime" in r.json()["error"]["details"]["fields"]


@pytest.mark.parametrize("over, field", [
    ({"building": None}, "building"),
    ({"building": "Tower Z"}, "building"),
    ({"photoKey": None}, "photo"),
    ({"photoKey": "visitor-photos/missing.jpg"}, "photo"),
    ({"hostId": "E1009"}, "hostId"),
    ({"email": None}, "email"),
    ({"purpose": "Other"}, "purposeOther"),
])
def test_walk_in_policy_fields(client, walk_in, over, field):
    r = register(client, walk_in(**over))
    assert r.status_code == 422, r.text
    assert field in r.json()["error"]["details"]["fields"]


@pytest.mark.parametrize("over", [{"mobile": "12345"}, {"fullName": "1234"}, {"email": "not-an-email"}])
def test_walk_in_field_format(client, walk_in, over):
    r = register(client, walk_in(**over))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_walk_in_not_allowed_location(client, walk_in):
    r = register(client, walk_in(locationId="NO-WALKIN", building=None, gate=None))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "POLICY_VIOLATION"


def test_location_without_host_approval_issues_pass(client, walk_in):
    r = register(client, walk_in(locationId="OPEN", building=None, gate=None, photoKey=None))
    assert r.status_code == 201, r.text
    assert r.json()["status"] == "APPROVED" and r.json()["passToken"].startswith("VAMS1.")


def test_photo_rejects_non_image(client, seed):
    r = client.post("/api/reception/photo", headers=RECEPTION, files={"photo": ("x.jpg", b"hello", "image/jpeg")})
    assert r.status_code == 400 and r.json()["error"]["code"] == "BAD_PHOTO"


# ------------------------------------------------------------------ decisions


@pytest.mark.parametrize("who", ["RECEPTION", "SECURITY", "ADMIN"])
@pytest.mark.parametrize("action", ["approve", "reject"])
def test_nobody_decides_the_host_step_for_the_host(client, walk_in, who, action):
    """Decisions D3 and D4: reception, security and admin cannot approve or reject for the host."""
    from tests import conftest
    vid = register(client, walk_in()).json()["id"]
    r = client.post(f"/api/reception/visits/{vid}/{action}", json={"remarks": "Host confirmed", "code": "REJ-04"},
                    headers=getattr(conftest, who))
    assert r.status_code in (404, 405)
    assert client.get(f"/api/reception/visits/{vid}", headers=RECEPTION).json()["status"] == "PENDING_HOST_APPROVAL"


def test_host_approval_issues_pass_and_audits(client, walk_in, db):
    v = approved_visit(client, walk_in)
    assert v["status"] == "APPROVED" and v["passId"] and v["passToken"].startswith("VAMS1." + v["id"])
    actions = db.scalars(select(AuditEvent.action).where(AuditEvent.entity_id == v["id"], AuditEvent.source != "MAIL")
                         .order_by(AuditEvent.id))
    assert list(actions) == ["VISIT_REGISTERED", "VISIT_APPROVED", "PASS_ISSUED"]
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "VISIT_APPROVED"))
    assert ev.actor_id == "E1001" and ev.source == "HOST_PORTAL" and ev.data == {"step": "host"}


def test_only_the_named_host_can_approve(client, walk_in):
    from app.core.errors import ApiError
    vid = register(client, walk_in()).json()["id"]
    other = Principal(user_id="E1002", name="Someone Else", roles=frozenset({Role.HOST}))
    with pytest.raises(ApiError) as e:
        approve(client, vid, host=other)
    assert e.value.status == 404


# ------------------------------------------------------------------ check-in / out


def test_check_in_and_out_by_qr(client, walk_in, clock):
    v = approved_visit(client, walk_in)
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": v["passToken"]},
                    headers=RECEPTION)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "CHECKED_IN" and r.json()["checkedInAt"]
    clock.set(2026, 12, 1, 11, 15)
    r = client.post("/api/reception/check-out", json={"passToken": v["passToken"]}, headers=RECEPTION)
    assert r.status_code == 200 and r.json()["status"] == "CHECKED_OUT"


def test_single_entry(client, walk_in):
    v = approved_visit(client, walk_in)
    body = {"requestId": v["id"], "identityCheck": "PASS"}
    client.post("/api/reception/check-in", json=body, headers=RECEPTION)
    r = client.post("/api/reception/check-in", json=body, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == "ALREADY_CHECKED_IN"
    client.post("/api/reception/check-out", json=body, headers=RECEPTION)
    r = client.post("/api/reception/check-in", json=body, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == "PASS_USED"


def test_check_in_pending_visit_refused_and_audited(client, walk_in, db):
    vid = register(client, walk_in()).json()["id"]
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": vid}, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == "NOT_APPROVED"
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_IN_DENIED"))
    assert ev is not None and ev.entity_id == vid and ev.remarks == "NOT_APPROVED"


def test_forged_and_revoked_tokens(client, walk_in):
    v = approved_visit(client, walk_in)
    forged = v["passToken"][:-3] + "AAA"
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": forged}, headers=RECEPTION)
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_PASS"
    other = v["passToken"].replace(v["passId"], "PDEADBEEF")
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": other}, headers=RECEPTION)
    assert r.status_code == 400  # signature no longer matches


@pytest.mark.parametrize("when, code", [
    ((2026, 12, 1, 8, 30), "TOO_EARLY"),
    ((2026, 12, 1, 11, 45), "VISIT_WINDOW_ENDED"),
    ((2026, 12, 2, 10, 0), "WRONG_DATE"),
])
def test_check_in_time_window(client, walk_in, clock, when, code):
    v = approved_visit(client, walk_in)
    clock.set(*when)
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": v["id"]}, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == code


def test_check_out_needs_check_in(client, walk_in):
    v = approved_visit(client, walk_in)
    r = client.post("/api/reception/check-out", json={"requestId": v["id"]}, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == "NOT_CHECKED_IN"


def test_gate_body_needs_exactly_one_identifier(client, seed):
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS"}, headers=RECEPTION)
    assert r.status_code == 422
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": "VR-2026-000999"},
                    headers=RECEPTION)
    assert r.status_code == 404


# ------------------------------------------------------------------ dashboard


def test_summary_matches_mock_shape(client, walk_in, clock):
    inside = approved_visit(client, walk_in)
    done = approved_visit(client, walk_in)
    register(client, walk_in(fullName="Sana Shaikh"))  # pending
    client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": inside["id"]}, headers=RECEPTION)
    client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": done["id"]}, headers=RECEPTION)
    clock.set(2026, 12, 1, 11, 0)
    client.post("/api/reception/check-out", json={"requestId": done["id"]}, headers=RECEPTION)

    r = client.get("/api/reception/summary", headers=RECEPTION)
    assert r.status_code == 200, r.text
    data = r.json()
    assert set(data) == {"stats", "visitorTrend", "recentActivity"}
    assert data["stats"] == {"expectedToday": 3, "currentlyInside": 1, "pendingApprovals": 1,
                             "completedToday": 1, "totalThisMonth": 3}
    assert len(data["visitorTrend"]) == 7
    assert data["visitorTrend"][-1] == {"date": "1 Dec", "isoDate": "2026-12-01", "visitors": 2}
    first = data["recentActivity"][0]
    assert first["status"] == "checked_out" and first["visitId"] == done["id"]
    assert first["time"] == "11:00 AM" and first["purpose"] == "Official meeting"
    assert {a["status"] for a in data["recentActivity"]} == {"checked_in", "checked_out", "pending"}


def test_summary_location_filter(client, walk_in):
    approved_visit(client, walk_in)
    r = client.get("/api/reception/summary", params={"locationId": "OPEN"}, headers=RECEPTION)
    assert r.json()["stats"]["expectedToday"] == 0


def test_expected_and_search(client, walk_in):
    approved_visit(client, walk_in)
    register(client, walk_in(fullName="Neha Kulkarni", startTime="09:00", endTime="09:45"))
    rows = client.get("/api/reception/expected", headers=RECEPTION).json()
    assert [r["visitor"]["name"] for r in rows] == ["Neha Kulkarni", "Amit Deshpande"]

    page = client.get("/api/reception/visits", params={"q": "neha"}, headers=RECEPTION).json()
    assert page["total"] == 1 and page["items"][0]["visitor"]["name"] == "Neha Kulkarni"
    page = client.get("/api/reception/visits", params={"status": "APPROVED"}, headers=RECEPTION).json()
    assert page["total"] == 1
    assert client.get("/api/reception/visits", params={"status": "NOPE"}, headers=RECEPTION).status_code == 422
    page = client.get("/api/reception/visits", params={"q": "%"}, headers=RECEPTION).json()
    assert page["total"] == 0  # wildcards are escaped


# ------------------------------------------------------------------ directory / locations / audit


def test_locations_and_policy(client, seed):
    names = [x["id"] for x in client.get("/api/locations").json()]
    assert "HO-MAIN" in names
    pol = client.get("/api/locations/HO-MAIN/policy").json()
    assert pol["fields"]["building"]["required"] is True and pol["hours"] == {"start": "09:00", "end": "18:00"}
    assert client.get("/api/locations/NOPE/policy").status_code == 404


def test_host_search(client, seed):
    assert client.get("/api/hosts/search", params={"q": "pr"}, headers=RECEPTION).json() == []
    hits = client.get("/api/hosts/search", params={"q": "priya"}, headers=RECEPTION).json()
    assert hits == [{"id": "E1001", "name": "Priya Nair", "department": "Planning"}]
    assert client.get("/api/hosts/search", params={"q": "former"}, headers=RECEPTION).json() == []


def test_audit_log_is_append_only(client, walk_in, db):
    register(client, walk_in())
    db.flush()
    with pytest.raises(DBAPIError, match="append-only"):
        with db.begin_nested():
            db.execute(text("UPDATE audit_event SET remarks = 'x'"))
    with pytest.raises(DBAPIError, match="append-only"):
        with db.begin_nested():
            db.execute(text("DELETE FROM audit_event"))


def test_photo_too_large(client, seed, monkeypatch):
    from app.core.config import get_settings

    get_settings().max_photo_bytes = 50
    r = client.post("/api/reception/photo", headers=RECEPTION, files={"photo": ("p.jpg", JPEG, "image/jpeg")})
    assert r.status_code == 413
