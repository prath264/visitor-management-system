"""Regression tests for Lord's reception backend audit, round 2 (#4, #5, #7, #9), decisions D1-D4."""

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import DBAPIError

from app.core.security import Principal, Role
from app.modules.audit.models import AuditEvent
from app.modules.locations.models import LocationPolicy
from app.modules.locations.service import current_policy, set_policy
from app.modules.visits.models import Visit
from tests.conftest import ADMIN, OPEN_DESK, RECEPTION, SECURITY
from tests.test_reception import approve, approved_visit, check_in, register

SEC_ONLY_OPEN = {"X-Dev-User-Id": "sec02", "X-Dev-User-Name": "Open Gate", "X-Dev-Roles": "security",
                 "X-Dev-Locations": "OPEN"}


def sec_pending(client, walk_in):
    """A SEC visit that the host step has passed: now waiting for security."""
    r = register(client, walk_in(locationId="SEC", building=None, gate=None))
    assert r.status_code == 201, r.text
    v = approve(client, r.json()["id"])
    assert v["status"] == "PENDING_SECURITY_APPROVAL" and v["passToken"] is None, v
    return v["id"]


# ------------------------------------------------------------------ #4 security step


def test_security_approve_issues_pass_and_audits(client, walk_in, db):
    vid = sec_pending(client, walk_in)
    r = client.post(f"/api/reception/visits/{vid}/security-approve", json={}, headers=SECURITY)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "APPROVED" and r.json()["passToken"].startswith("VAMS1." + vid)
    ev = db.scalar(select(AuditEvent).where(AuditEvent.entity_id == vid, AuditEvent.data["step"].astext == "security"))
    assert ev.action == "VISIT_APPROVED" and ev.actor_id == "sec01" and ev.old_status == "PENDING_SECURITY_APPROVAL"
    # The pass works at the gate.
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": r.json()["passToken"]},
                    headers=RECEPTION)
    assert r.status_code == 200, r.text


def test_security_step_only_for_security_role_and_location(client, walk_in):
    vid = sec_pending(client, walk_in)
    url = f"/api/reception/visits/{vid}/security-approve"
    for who in (RECEPTION, ADMIN):
        assert client.post(url, json={}, headers=who).status_code == 403
    assert client.post(url, json={}, headers=SEC_ONLY_OPEN).status_code == 404


def test_security_approve_needs_pending_security(client, walk_in):
    vid = register(client, walk_in()).json()["id"]  # waiting for the host, not security
    r = client.post(f"/api/reception/visits/{vid}/security-approve", json={}, headers=SECURITY)
    assert r.status_code == 409


def test_security_approve_refuses_past_date(client, walk_in, clock):
    vid = sec_pending(client, walk_in)
    clock.set(2026, 12, 2, 9, 0)
    r = client.post(f"/api/reception/visits/{vid}/security-approve", json={}, headers=SECURITY)
    assert r.status_code == 409


# ------------------------------------------------------------------ #9 security reject: remarks + codes


def test_security_reject_needs_remarks_and_approval_stage_code(client, walk_in, db):
    vid = sec_pending(client, walk_in)
    url = f"/api/reception/visits/{vid}/security-reject"
    assert client.post(url, json={"code": "REJ-05"}, headers=SECURITY).status_code == 422
    assert client.post(url, json={"code": "REJ-05", "remarks": "  "}, headers=SECURITY).status_code == 422
    for gate_code in ("REJ-09", "REJ-12", "REJ-13", "REJ-99"):
        assert client.post(url, json={"code": gate_code, "remarks": "Not allowed"}, headers=SECURITY).status_code == 422
    r = client.post(url, json={"code": "REJ-14", "remarks": "Name on watch list"}, headers=SECURITY)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "REJECTED"
    assert r.json()["rejection"] == {"code": "REJ-14", "remarks": "Name on watch list"}
    ev = db.scalar(select(AuditEvent).where(AuditEvent.entity_id == vid, AuditEvent.action == "VISIT_REJECTED"))
    assert ev.reason_code == "REJ-14" and ev.data == {"step": "security"}


def test_reception_cannot_security_reject(client, walk_in):
    vid = sec_pending(client, walk_in)
    r = client.post(f"/api/reception/visits/{vid}/security-reject", json={"code": "REJ-05", "remarks": "No"},
                    headers=RECEPTION)
    assert r.status_code == 403


# ------------------------------------------------------------------ #5 invalid / unknown passes are logged


def test_forged_qr_is_refused_and_logged(client, walk_in, db):
    token = "VAMS1.VR-2026-000001.fakepass.badsig"  # noqa: S105 - a forged token, not a secret
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": token}, headers=RECEPTION)
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_PASS"
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_IN_DENIED"))
    assert ev.entity_type == "pass" and ev.reason_code == "REJ-12" and ev.remarks == "INVALID_PASS"
    assert len(ev.data["tokenFingerprint"]) == 16 and token not in str(ev.data)
    r = client.post("/api/reception/check-out", json={"passToken": "garbage"}, headers=RECEPTION)
    assert r.status_code == 400
    assert db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_OUT_DENIED")).remarks == "INVALID_PASS"


def test_unknown_request_id_is_logged(client, seed, db):
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": "VR-2026-999999"},
                    headers=RECEPTION)
    assert r.status_code == 404
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_IN_DENIED"))
    assert ev.entity_type == "visit" and ev.entity_id == "VR-2026-999999" and ev.remarks == "NOT_FOUND"


def test_check_out_refusals_are_logged(client, walk_in, db):
    v = approved_visit(client, walk_in)
    r = client.post("/api/reception/check-out", json={"requestId": v["id"]}, headers=RECEPTION)
    assert r.status_code == 409 and r.json()["error"]["code"] == "NOT_CHECKED_IN"
    r = client.post("/api/reception/check-out", json={"requestId": v["id"]}, headers=OPEN_DESK)
    assert r.status_code == 409 and r.json()["error"]["code"] == "WRONG_LOCATION"
    remarks = db.scalars(select(AuditEvent.remarks).where(AuditEvent.action == "CHECK_OUT_DENIED")
                         .order_by(AuditEvent.id)).all()
    assert remarks == ["NOT_CHECKED_IN", "WRONG_LOCATION"]


# ------------------------------------------------------------------ #7 / D2 policy versioning


ADMIN_P = Principal(user_id="adm01", name="Admin", roles=frozenset({Role.ADMIN}), location_ids=None)


def test_visit_records_policy_version_and_keeps_it_after_a_change(client, walk_in, db, clock):
    vid = register(client, walk_in(locationId="SEC", building=None, gate=None)).json()["id"]
    v1 = current_policy(db, "SEC")
    assert db.get(Visit, vid).policy_version_id == v1.id
    # The location drops the security step. The visit already registered keeps the rules it was made under.
    v2 = set_policy(db, ADMIN_P, clock.now, "SEC", {"fields": {"photo": {"show": True, "required": False}}},
                    "Security step removed", source="TEST")
    db.flush()
    assert v2.version == 2 and current_policy(db, "SEC").id == v2.id
    db.refresh(v1)
    assert v1.effective_to == clock.now
    assert approve(client, vid)["status"] == "PENDING_SECURITY_APPROVAL"
    # A new visit uses version 2 and goes straight to approved.
    vid2 = register(client, walk_in(locationId="SEC", building=None, gate=None)).json()["id"]
    assert db.get(Visit, vid2).policy_version_id == v2.id
    assert approve(client, vid2)["status"] == "APPROVED"
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "POLICY_CHANGED"))
    assert ev.entity_id == str(v2.id) and ev.data == {"version": 2, "previousVersionId": v1.id}


def test_policy_endpoint_serves_current_version(client, seed, db, clock):
    assert client.get("/api/locations/OPEN/policy").json()["hostApprovalRequired"] is False
    set_policy(db, ADMIN_P, clock.now, "OPEN", {"hostApprovalRequired": True}, "Host approval needed", source="TEST")
    db.flush()
    assert client.get("/api/locations/OPEN/policy").json()["hostApprovalRequired"] is True


def _savepoint_error(db, stmt):
    sp = db.begin_nested()
    with pytest.raises(DBAPIError):
        db.execute(stmt)
    sp.rollback()


def test_policy_versions_cannot_be_edited_or_deleted(seed, db):
    row = current_policy(db, "OPEN")
    _savepoint_error(db, update(LocationPolicy).where(LocationPolicy.id == row.id).values(rules={}))
    _savepoint_error(db, text("DELETE FROM location_policy WHERE id = :i").bindparams(i=row.id))
    _savepoint_error(db, text("TRUNCATE location_policy CASCADE"))
    # Only one current version per location.
    _savepoint_error(db, text("INSERT INTO location_policy (location_id, version, rules, effective_from, created_by) "
                              "VALUES ('OPEN', 2, '{}', now(), 't')"))


def test_location_without_policy_cannot_take_walk_ins(client, walk_in, db):
    from app.modules.locations.models import Location
    db.add(Location(id="NEW", name="New Site", active=True, location_type="office"))
    db.flush()
    r = client.post("/api/reception/visits", json=walk_in(locationId="NEW"), headers=ADMIN)
    assert r.status_code == 422
    assert client.get("/api/locations/NEW/policy").status_code == 404


# ------------------------------------------------------------------ D1 identity check at the gate


def test_check_in_requires_identity_result(client, walk_in):
    v = approved_visit(client, walk_in)
    r = client.post("/api/reception/check-in", json={"requestId": v["id"]}, headers=RECEPTION)
    assert r.status_code == 422
    r = client.post("/api/reception/check-in", json={"requestId": v["id"], "identityCheck": "MAYBE"},
                    headers=RECEPTION)
    assert r.status_code == 422


def test_identity_fail_refuses_entry(client, walk_in, db):
    v = approved_visit(client, walk_in)
    r = check_in(client, identity="FAIL", requestId=v["id"])
    assert r.status_code == 409 and r.json()["error"]["code"] == "IDENTITY_FAILED"
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_IN_DENIED"))
    assert ev.reason_code == "REJ-03" and ev.entity_id == v["id"]
    assert client.get(f"/api/reception/visits/{v['id']}", headers=RECEPTION).json()["status"] == "APPROVED"


def test_manual_review_puts_visit_on_hold(client, walk_in, db):
    v = approved_visit(client, walk_in)
    r = check_in(client, identity="MANUAL_REVIEW", requestId=v["id"], remarks="Photo does not match")
    assert r.status_code == 409 and r.json()["error"]["code"] == "ON_HOLD"
    got = client.get(f"/api/reception/visits/{v['id']}", headers=RECEPTION).json()
    assert got["status"] == "ON_HOLD" and got["holdReason"] == "IDENTITY_REVIEW" and got["checkedInAt"] is None
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "VISIT_HELD"))
    assert ev.old_status == "APPROVED" and ev.new_status == "ON_HOLD" and ev.reason_code == "IDENTITY_REVIEW"
    assert ev.remarks == "Photo does not match"
    # Still on hold: a second scan, even with PASS, does not admit.
    r = check_in(client, identity="PASS", requestId=v["id"])
    assert r.status_code == 409 and r.json()["error"]["code"] == "ON_HOLD"


def test_manual_review_only_after_other_checks_pass(client, walk_in, clock):
    v = approved_visit(client, walk_in)
    clock.set(2026, 12, 1, 12, 0)  # after the visit window
    r = check_in(client, identity="MANUAL_REVIEW", requestId=v["id"])
    assert r.json()["error"]["code"] == "VISIT_WINDOW_ENDED"
