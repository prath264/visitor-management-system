"""Visitor portal: OTP sign-in, the visitor token, submit (host email in log mode only), my visits, cancel and
reschedule. No real SMS or email is ever sent."""

import logging
import re
import threading
from datetime import datetime

import pytest
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.core.clock import local_tz
from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.modules.audit.models import AuditEvent
from app.modules.directory.models import Employee
from app.modules.notifications import service as mail
from app.modules.notifications.models import HostActionToken, MailOutbox, MailStatus
from app.modules.notifications.service import Kind
from app.modules.visitor import otp
from app.modules.visitor.models import VisitorOtp
from app.modules.visitor.tokens import issue
from app.modules.visits.models import Visit
from tests.conftest import JPEG

MOBILE = "9876543210"
LINK = re.compile(r"/host/decision\?token=([A-Za-z0-9_-]+)&action=approve")
HOST = {"X-Dev-User-Id": "E1001", "X-Dev-User-Name": "Priya Nair", "X-Dev-Roles": "host"}


def err(r):
    return r.json()["error"]["code"]


def send(client, mobile=MOBILE):
    return client.post("/api/visitor/otp/send", json={"mobile": mobile})


def verify(client, otp="123456", mobile=MOBILE):
    return client.post("/api/visitor/otp/verify", json={"mobile": mobile, "otp": otp})


def sign_in(client, mobile=MOBILE) -> dict:
    assert send(client, mobile).status_code == 200
    r = verify(client, mobile=mobile)
    assert r.status_code == 200, r.text
    return {"X-Visitor-Token": r.json()["token"]}


@pytest.fixture
def visitor(client, seed, db):
    db.get(Employee, "E1001").email = "priya.nair@acme.example"
    db.flush()
    return sign_in(client)


@pytest.fixture
def body(client, visitor):
    r = client.post("/api/visitor/photo", headers=visitor, files={"photo": ("p.jpg", JPEG, "image/jpeg")})
    assert r.status_code == 200, r.text
    key = r.json()["photoKey"]

    def make(**over):
        b = {"visitType": "NORMAL", "locationId": "HO-MAIN", "building": "Tower A", "gate": "Gate 1 (Main)",
             "fullName": "Amit Deshpande", "email": "amit@example.com", "company": "L&T", "hostId": "E1001",
             "purpose": "Official meeting", "date": "2026-12-02", "startTime": "11:00", "endTime": "12:00",
             "photoKey": key}
        b.update(over)
        return b
    return make


# ------------------------------------------------------------------ OTP


def test_otp_send_and_verify(client, seed):
    r = send(client)
    assert r.status_code == 200
    assert r.json() == {"expiresInSeconds": 300, "resendAfterSeconds": 30, "resendsLeft": 3}
    assert err(verify(client, "000000")) == "OTP_INVALID"
    r = verify(client)
    assert r.status_code == 200 and r.json()["expiresInSeconds"] == 1800 and r.json()["token"]
    # Single use.
    assert err(verify(client)) == "OTP_NOT_SENT"


def test_otp_stored_only_as_hash(client, seed, db):
    from app.modules.visitor.models import VisitorOtp

    send(client)
    row = db.get(VisitorOtp, MOBILE)
    assert row.code_hash and "123456" not in row.code_hash


def test_otp_bad_mobile(client, seed):
    r = send(client, "12345")
    assert r.status_code == 422 and err(r) == "VALIDATION_ERROR"


def test_otp_resend_rules(client, seed, clock):
    send(client)
    r = send(client)
    assert r.status_code == 429 and err(r) == "OTP_RESEND_TOO_SOON"
    assert r.json()["error"]["details"]["retryAfterSeconds"] > 0
    for left in (2, 1, 0):
        clock.set(2026, 12, 1, 10, 3 - left)
        r = send(client)
        assert r.status_code == 200 and r.json()["resendsLeft"] == left
    clock.set(2026, 12, 1, 10, 5)
    r = send(client)
    assert r.status_code == 429 and err(r) == "OTP_RESEND_LIMIT"
    clock.set(2026, 12, 1, 11, 1)  # new window
    assert send(client).status_code == 200


def test_otp_expiry_and_lock(client, seed, clock, db):
    send(client)
    clock.set(2026, 12, 1, 10, 5, 1)
    assert err(verify(client)) == "OTP_EXPIRED"
    clock.set(2026, 12, 1, 10, 6)
    send(client)
    for left in (4, 3, 2, 1):
        r = verify(client, "999999")
        assert r.json()["error"]["details"]["attemptsLeft"] == left
    assert err(verify(client, "999999")) == "OTP_LOCKED"
    assert err(verify(client)) == "OTP_LOCKED"  # even the right code
    assert db.scalar(select(AuditEvent).where(AuditEvent.action == "OTP_LOCKED")).actor_role == "visitor"


def test_otp_refused_outside_dev(client, seed):
    client.app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, app_env="staging", auth_mode="entra", otp_dev_code="")
    r = send(client)
    assert r.status_code == 503 and err(r) == "OTP_SMS_NOT_CONFIGURED"


def test_dev_code_and_dev_secret_refused_in_prod():
    base = dict(_env_file=None, app_env="prod", auth_mode="entra", pass_signing_secret="p" * 32,
                storage_backend="local")
    for extra, msg in (({}, "VAMS_VISITOR_TOKEN_SECRET"), ({"visitor_token_secret": "v" * 40, "otp_dev_code": "123456"},
                                                           "VAMS_OTP_DEV_CODE")):
        s = Settings(**{**base, **extra})
        object.__setattr__(s, "storage_backend", "x")  # get past the storage check
        with pytest.raises(RuntimeError, match=msg):
            s.validate_for_environment()


def test_token_required_and_checked(client, seed):
    assert err(client.get("/api/visitor/visits")) == "UNAUTHENTICATED"
    assert client.get("/api/visitor/visits", headers={"X-Visitor-Token": "x.y.z"}).status_code == 401
    forged = Settings(_env_file=None, visitor_token_secret="another-secret-" + "z" * 30)
    token, _ = issue(forged, MOBILE)
    assert client.get("/api/visitor/visits", headers={"X-Visitor-Token": token}).status_code == 401


# ------------------------------------------------------------------ submit


def test_submit_reaches_host_by_logged_email(client, body, visitor, db, caplog):
    caplog.set_level(logging.INFO, logger="vams.mail")
    r = client.post("/api/visits", json=body(), headers=visitor)
    assert r.status_code == 201, r.text
    v = r.json()
    assert re.match(r"^VR-2026-\d{6}$", v["id"])
    assert v["status"] == "PENDING_HOST_APPROVAL" and v["channel"] == "VISITOR_WEB"
    assert v["visitor"]["mobile"] == MOBILE and v["passToken"] is None
    rows = db.scalars(select(MailOutbox).where(MailOutbox.visit_id == v["id"]).order_by(MailOutbox.id)).all()
    assert [(m.kind, m.to_address, m.status, m.mode) for m in rows] == [
        (Kind.HOST_APPROVAL_REQUEST, "priya.nair@acme.example", "LOGGED", "log"),
        (Kind.VISITOR_REQUEST_SUBMITTED, "amit@example.com", "LOGGED", "log"),
    ]
    token = LINK.findall(caplog.text)[0]
    # The host decides from the email link: the whole path works end to end.
    r = client.post("/api/host-actions/decide", json={"token": token, "decision": "APPROVE"})
    assert r.status_code == 200, r.text
    mine = client.get(f"/api/visitor/visits/{v['id']}", headers=visitor).json()
    assert mine["status"] == "APPROVED" and mine["passToken"]
    ev = db.scalar(select(AuditEvent).where(AuditEvent.entity_id == v["id"], AuditEvent.action == "VISIT_REGISTERED"))
    assert ev.actor_id == f"visitor:{MOBILE}" and ev.actor_role == "visitor" and ev.source == "VISITOR_WEB"


def test_submit_mobile_comes_from_token(client, body, visitor):
    r = client.post("/api/visits", json=body(mobile="9123456789"), headers=visitor)
    assert r.status_code == 201 and r.json()["visitor"]["mobile"] == MOBILE


def test_submit_validation(client, body, visitor):
    r = client.post("/api/visits", json=body(hostId="E1009", building=None), headers=visitor)
    assert r.status_code == 422 and set(r.json()["error"]["details"]["fields"]) == {"hostId", "building"}
    r = client.post("/api/visits", json=body(photoKey="visitor-photos/nope.jpg"), headers=visitor)
    assert r.json()["error"]["details"]["fields"] == {"photo": "The photo was not found. Please retake it."}
    # Online booking keeps the notice period (walk-in skips it).
    r = client.post("/api/visits", json=body(date="2026-12-01", startTime="10:30", endTime="11:00"), headers=visitor)
    assert r.status_code == 422 and err(r) == "POLICY_VIOLATION"
    assert client.post("/api/visits", json=body()).status_code == 401


def test_submit_without_host_approval_issues_pass(client, body, visitor):
    r = client.post("/api/visits", json=body(locationId="OPEN", building=None, gate=None), headers=visitor)
    assert r.status_code == 201 and r.json()["status"] == "APPROVED" and r.json()["passToken"]


def test_photo_upload_checks(client, visitor):
    r = client.post("/api/visitor/photo", headers=visitor, files={"photo": ("p.gif", b"GIF89a", "image/gif")})
    assert r.status_code == 400 and err(r) == "BAD_PHOTO"
    assert client.post("/api/visitor/photo", files={"photo": ("p.jpg", JPEG, "image/jpeg")}).status_code == 401


# ------------------------------------------------------------------ my visits


def test_my_visits_are_mine_only(client, body, visitor, seed):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    items = client.get("/api/visitor/visits", headers=visitor).json()["items"]
    assert [i["id"] for i in items] == [vid]
    other = {"X-Visitor-Token": issue(get_settings(), "9000000001")[0]}
    assert client.get("/api/visitor/visits", headers=other).json()["items"] == []
    r = client.get(f"/api/visitor/visits/{vid}", headers=other)
    assert r.status_code == 404
    assert client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "x"}, headers=other).status_code == 404


def test_cancel(client, body, visitor, db, caplog):
    caplog.set_level(logging.INFO, logger="vams.mail")
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    token = LINK.findall(caplog.text)[0]
    r = client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": " "}, headers=visitor)
    assert r.status_code == 422
    r = client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "Meeting moved"}, headers=visitor)
    assert r.status_code == 200 and r.json()["status"] == "CANCELLED"
    # The host's email link stops working.
    assert client.post("/api/host-actions/preview", json={"token": token}).status_code == 410
    r = client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "again"}, headers=visitor)
    assert r.status_code == 409 and err(r) == "INVALID_STATE"


def test_cancel_after_start_refused(client, body, visitor, clock):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    clock.set(2026, 12, 2, 11, 0)
    r = client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "late"}, headers=visitor)
    assert r.status_code == 409


def test_reschedule_approved_goes_back_to_host(client, body, visitor, db, caplog):
    caplog.set_level(logging.INFO, logger="vams.mail")
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    first = LINK.findall(caplog.text)[0]
    client.post("/api/host-actions/decide", json={"token": first, "decision": "APPROVE"})
    old_pass = client.get(f"/api/visitor/visits/{vid}", headers=visitor).json()["passId"]
    assert old_pass
    caplog.clear()
    r = client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor,
                    json={"date": "2026-12-03", "startTime": "14:00", "endTime": "15:00", "reason": "Clash"})
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["status"] == "PENDING_HOST_APPROVAL" and v["passId"] is None and v["date"] == "2026-12-03"
    second = LINK.findall(caplog.text)
    assert len(second) == 1 and second[0] != first
    ev = db.scalar(select(AuditEvent).where(AuditEvent.entity_id == vid, AuditEvent.action == "VISIT_RESCHEDULED"))
    assert ev.data["revokedPassId"] == old_pass


def test_reschedule_checks_policy_and_reason(client, body, visitor):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    r = client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor,
                    json={"date": "2026-12-03", "startTime": "20:00", "endTime": "21:00", "reason": "Clash"})
    assert r.status_code == 422 and err(r) == "POLICY_VIOLATION"
    r = client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor,
                    json={"date": "2026-12-03", "startTime": "14:00", "endTime": "15:00"})
    assert r.status_code == 422


def test_unused_links_revoked_on_reschedule(client, body, visitor, db):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor,
                json={"date": "2026-12-03", "startTime": "14:00", "endTime": "15:00", "reason": "Clash"})
    rows = db.scalars(select(HostActionToken).where(HostActionToken.visit_id == vid)
                      .order_by(HostActionToken.id)).all()
    assert len(rows) == 2 and rows[0].revoked_at is not None and rows[1].revoked_at is None


# ------------------------------------------------------------------ host portal


def test_host_portal_lists_and_decides(client, body, visitor):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    r = client.get("/api/host/visits", params={"view": "approvals", "filter": "pending"}, headers=HOST)
    assert r.status_code == 200 and [i["id"] for i in r.json()["items"]] == [vid]
    assert client.get("/api/host/summary", headers=HOST).json()["pending"] == 1
    other = {"X-Dev-User-Id": "E2000", "X-Dev-User-Name": "Someone", "X-Dev-Roles": "host"}
    assert client.get("/api/host/visits", headers=other).json()["items"] == []
    assert client.post(f"/api/host/visits/{vid}/approve", json={}, headers=other).status_code == 404
    reception = {"X-Dev-User-Id": "rcp01", "X-Dev-User-Name": "R", "X-Dev-Roles": "reception,admin"}
    assert client.post(f"/api/host/visits/{vid}/approve", json={}, headers=reception).status_code == 404
    r = client.post(f"/api/host/visits/{vid}/approve", json={}, headers=HOST)
    assert r.status_code == 200 and r.json()["status"] == "APPROVED" and r.json()["hostDecision"] == "approved"
    r = client.get("/api/host/visits", params={"view": "approvals", "filter": "approved"}, headers=HOST)
    assert [i["id"] for i in r.json()["items"]] == [vid]
    r = client.get("/api/host/visits", params={"view": "visits", "filter": "upcoming"}, headers=HOST)
    assert [i["id"] for i in r.json()["items"]] == [vid]
    assert client.post(f"/api/host/visits/{vid}/approve", json={}, headers=HOST).status_code == 409


def test_host_portal_reject(client, body, visitor):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    assert client.post(f"/api/host/visits/{vid}/reject", json={"remarks": " "}, headers=HOST).status_code == 422
    r = client.post(f"/api/host/visits/{vid}/reject", json={"remarks": "Not in office"}, headers=HOST)
    assert r.status_code == 200 and r.json()["status"] == "REJECTED"
    r = client.get("/api/host/visits", params={"view": "approvals", "filter": "rejected"}, headers=HOST)
    assert [i["id"] for i in r.json()["items"]] == [vid] and r.json()["items"][0]["hostDecision"] == "rejected"
    assert client.get("/api/host/visits", params={"filter": "nope"}, headers=HOST).status_code == 422
    assert client.get("/api/host/visits").status_code == 401


# ------------------------------------------------------------------ verify review fixes

RESCHEDULE = {"date": "2026-12-03", "startTime": "14:00", "endTime": "15:00", "reason": "Clash"}


def test_rescheduled_visit_is_pending_again_for_the_host(client, body, visitor):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    assert client.post(f"/api/host/visits/{vid}/approve", json={}, headers=HOST).status_code == 200
    r = client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor, json=RESCHEDULE)
    assert r.status_code == 200 and r.json()["status"] == "PENDING_HOST_APPROVAL"

    def ids(f):
        r = client.get("/api/host/visits", params={"view": "approvals", "filter": f}, headers=HOST)
        return {i["id"]: i["hostDecision"] for i in r.json()["items"]}

    assert ids("pending") == {vid: None}
    assert ids("approved") == {}
    assert client.get(f"/api/host/visits/{vid}", headers=HOST).json()["hostDecision"] is None
    # Approving again counts again.
    assert client.post(f"/api/host/visits/{vid}/approve", json={}, headers=HOST).status_code == 200
    assert ids("approved") == {vid: "approved"}


def test_reschedule_refused_when_host_has_left(client, body, visitor, db):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    db.get(Employee, "E1001").active = False
    db.flush()
    r = client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor, json=RESCHEDULE)
    assert r.status_code == 422 and "hostId" in r.json()["error"]["details"]["fields"]


def test_cancel_clears_pass_issued_at(client, body, visitor, db):
    r = client.post("/api/visits", json=body(locationId="OPEN", building=None, gate=None), headers=visitor)
    vid = r.json()["id"]
    assert client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "No"}, headers=visitor).status_code == 200
    v = db.get(Visit, vid)
    db.refresh(v)
    assert v.pass_id is None and v.pass_issued_at is None


def test_queued_host_mail_is_skipped_once_cancelled(client, body, visitor, db, clock, caplog):
    caplog.set_level(logging.INFO, logger="vams.mail")
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    visit = db.get(Visit, vid)
    # A host email still queued (for example a failed send waiting for a retry).
    row = mail.enqueue(db, kind=mail.Kind.HOST_APPROVAL_REQUEST, visit=visit, to="priya.nair@acme.example",
                       now=clock.now)
    assert client.post(f"/api/visitor/visits/{vid}/cancel", json={"reason": "No"}, headers=visitor).status_code == 200
    links_before = db.scalar(select(text("count(*)")).select_from(HostActionToken).where(
        HostActionToken.visit_id == vid))
    caplog.clear()
    mail.dispatch(db, get_settings(), clock.now, [row.id])
    db.refresh(row)
    assert row.status == MailStatus.SKIPPED
    assert db.scalar(select(text("count(*)")).select_from(HostActionToken).where(
        HostActionToken.visit_id == vid)) == links_before
    assert not LINK.findall(caplog.text)


def test_past_dated_request_leaves_the_pending_list(client, body, visitor, clock):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    params = {"view": "approvals", "filter": "pending"}
    assert [i["id"] for i in client.get("/api/host/visits", params=params, headers=HOST).json()["items"]] == [vid]
    clock.set(2026, 12, 3, 9, 0)
    assert client.get("/api/host/visits", params=params, headers=HOST).json()["items"] == []
    assert client.get("/api/host/summary", headers=HOST).json()["pending"] == 0


def test_two_otp_sends_at_once_do_not_crash(engine, client):
    """Both requests for a new mobile lock the same row: one sends, the other is told to wait (never a 500)."""
    mobile, now = "9000000077", datetime(2026, 12, 1, 10, 0, tzinfo=local_tz())
    cfg = get_settings()
    first, second = Session(engine), Session(engine)
    try:
        # The first send has created the row but not committed yet.
        first.execute(text("INSERT INTO visitor_otp (mobile, window_started_at, sent_at, expires_at, sends, "
                           "wrong_attempts) VALUES (:m, :t, :t, :t, 0, 0)"), {"m": mobile, "t": now})
        outcome = {}

        def other():
            try:
                outcome["ok"] = otp.send(second, cfg, now, mobile)
            except ApiError as e:
                outcome["error"] = e.code
            except Exception as e:  # noqa: BLE001 - the bug this guards against
                outcome["crash"] = repr(e)

        t = threading.Thread(target=other)
        t.start()
        t.join(1)  # blocked on the first session's row
        assert t.is_alive()
        otp.send(first, cfg, now, mobile)  # the first send finishes and commits
        t.join(10)
        assert outcome == {"error": "OTP_RESEND_TOO_SOON"}
    finally:
        first.rollback()
        second.rollback()
        first.execute(delete(VisitorOtp).where(VisitorOtp.mobile == mobile))
        first.commit()
        first.close()
        second.close()


def test_reschedule_skips_host_mail_for_the_old_time(client, body, visitor, db, clock):
    vid = client.post("/api/visits", json=body(), headers=visitor).json()["id"]
    old = mail.enqueue(db, kind=mail.Kind.HOST_APPROVAL_REQUEST, visit=db.get(Visit, vid),
                       to="priya.nair@acme.example", now=clock.now)
    assert client.post(f"/api/visitor/visits/{vid}/reschedule", headers=visitor, json=RESCHEDULE).status_code == 200
    db.refresh(old)
    assert old.status == MailStatus.SKIPPED
    newest = db.scalars(select(MailOutbox)
                        .where(MailOutbox.visit_id == vid, MailOutbox.kind == Kind.HOST_APPROVAL_REQUEST)
                        .order_by(MailOutbox.id.desc())).first()
    assert newest.status == MailStatus.LOGGED
