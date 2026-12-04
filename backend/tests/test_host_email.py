"""Host approval email: outbox, single-use Approve / Reject links, and the Graph sender (mocked).
No test can send real mail: the suite runs in mail mode "log" and "send" is refused in test."""

import json
import logging
import re

import httpx
import pytest
from sqlalchemy import select

from app.core.config import Settings
from app.core.security import Principal, Role
from app.modules.audit.models import AuditEvent
from app.modules.directory.models import Employee
from app.modules.notifications.graph_mail import GraphMailer
from app.modules.notifications.models import HostActionToken, MailOutbox
from app.modules.notifications.service import Kind, dispatch, enqueue
from app.modules.visits.approvals import host_approve
from app.modules.visits.models import Visit
from tests.conftest import RECEPTION

LINK = re.compile(r"/host/decision\?token=([A-Za-z0-9_-]+)&action=approve")
HOST = {"X-Dev-User-Id": "E1001", "X-Dev-User-Name": "Priya Nair", "X-Dev-Roles": "host"}


@pytest.fixture
def host_email(db, seed):
    db.get(Employee, "E1001").email = "priya.nair@acme.example"
    db.flush()


@pytest.fixture
def submitted(client, walk_in, host_email, caplog):
    """Registers a visit and returns (visit id, token taken from the logged host email)."""
    caplog.set_level(logging.INFO, logger="vams.mail")
    r = client.post("/api/reception/visits", json=walk_in(), headers=RECEPTION)
    assert r.status_code == 201, r.text
    tokens = LINK.findall(caplog.text)
    assert len(tokens) == 1
    return r.json()["id"], tokens[0]


def preview(client, token, headers=None):
    return client.post("/api/host-actions/preview", json={"token": token}, headers=headers or {})


def decide(client, token, decision="APPROVE", remarks=None, headers=None):
    return client.post("/api/host-actions/decide", json={"token": token, "decision": decision, "remarks": remarks},
                       headers=headers or {})


def err(r):
    return r.json()["error"]["code"]


# ------------------------------------------------------------------ outbox on submit


def test_submit_queues_host_and_visitor_mail_in_log_mode(submitted, db, caplog):
    vid, _ = submitted
    rows = db.scalars(select(MailOutbox).where(MailOutbox.visit_id == vid).order_by(MailOutbox.id)).all()
    assert [(r.kind, r.to_address, r.status, r.mode) for r in rows] == [
        (Kind.HOST_APPROVAL_REQUEST, "priya.nair@acme.example", "LOGGED", "log"),
        (Kind.VISITOR_REQUEST_SUBMITTED, "amit@example.com", "LOGGED", "log"),
    ]
    assert rows[0].subject.startswith("Visitor approval needed: Amit Deshpande")
    # The email carries what the host needs to decide, and never an OTP.
    text = "\n".join(r.getMessage() for r in caplog.get_records("setup"))
    for part in ("Amit Deshpande", "L&T", "Normal Visitor", "Official meeting", "10:00 to 11:30", "98XXXXXX10"):
        assert part in text
    assert "OTP" not in text.split("Visit request received")[0]
    audits = db.scalars(select(AuditEvent.action).where(AuditEvent.entity_id == vid,
                                                        AuditEvent.source == "MAIL")).all()
    assert audits == ["MAIL_LOGGED", "MAIL_LOGGED"]


def test_database_never_holds_a_working_link(submitted, db):
    _, token = submitted
    row = db.scalar(select(HostActionToken))
    assert row.token_hash != token and len(row.token_hash) == 64
    assert token not in json.dumps([e.data for e in db.scalars(select(AuditEvent)).all()], default=str)


def test_host_without_email_is_skipped(client, walk_in, db):
    r = client.post("/api/reception/visits", json=walk_in(), headers=RECEPTION)
    row = db.scalar(select(MailOutbox).where(MailOutbox.visit_id == r.json()["id"],
                                            MailOutbox.kind == Kind.HOST_APPROVAL_REQUEST))
    assert row.status == "SKIPPED" and row.last_error == "no email address"
    assert db.scalar(select(HostActionToken)) is None


def test_mail_mode_off_sends_nothing(client, walk_in, host_email, db, monkeypatch):
    from app.core.config import get_settings

    get_settings().mail_mode = "off"
    r = client.post("/api/reception/visits", json=walk_in(), headers=RECEPTION)
    rows = db.scalars(select(MailOutbox).where(MailOutbox.visit_id == r.json()["id"])).all()
    assert {x.status for x in rows} == {"SKIPPED"}
    assert db.scalar(select(HostActionToken)) is None


def test_no_mail_when_no_host_approval_needed(client, walk_in, host_email, db):
    r = client.post("/api/reception/visits", json=walk_in(locationId="OPEN", building=None, gate=None),
                    headers=RECEPTION)
    assert r.json()["status"] == "APPROVED"
    assert db.scalar(select(MailOutbox).where(MailOutbox.visit_id == r.json()["id"])) is None


# ------------------------------------------------------------------ preview / decide


def test_preview_shows_the_visit(client, submitted):
    vid, token = submitted
    r = preview(client, token)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["requestId"] == vid and p["status"] == "PENDING_HOST_APPROVAL"
    assert p["visitor"] == {"name": "Amit Deshpande", "company": "L&T", "mobile": "98XXXXXX10"}
    assert p["host"] == {"id": "E1001", "name": "Priya Nair"}
    assert p["startTime"] == "10:00" and p["goods"] == [] and p["expiresAt"]


def test_approve_records_decision_and_confirms(client, submitted, db, caplog):
    vid, token = submitted
    r = decide(client, token, "APPROVE")
    assert r.status_code == 200, r.text
    assert r.json() == {"decision": "APPROVE", "requestId": vid, "status": "APPROVED",
                        "message": "Thank you. The visit is approved."}
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "VISIT_APPROVED", AuditEvent.entity_id == vid))
    assert (ev.actor_id, ev.actor_role, ev.source) == ("E1001", "host", "HOST_EMAIL")
    assert ev.data["signedIn"] is False
    conf = db.scalar(select(MailOutbox).where(MailOutbox.kind == Kind.HOST_DECISION_CONFIRMATION))
    assert conf.status == "LOGGED" and conf.to_address == "priya.nair@acme.example"
    assert "You approved the visit" in caplog.text
    assert db.get(Visit, vid).pass_id is not None


def test_reject_needs_reason_and_sets_host_code(client, submitted, db):
    vid, token = submitted
    r = decide(client, token, "REJECT")
    assert r.status_code == 422 and err(r) == "VALIDATION_ERROR"
    r = decide(client, token, "REJECT", remarks="I am on leave that day")
    assert r.status_code == 200 and r.json()["status"] == "REJECTED"
    v = db.get(Visit, vid)
    assert (v.rejection_code, v.rejection_remarks) == ("REJ-04", "I am on leave that day")


def test_link_is_single_use(client, submitted, db):
    _, token = submitted
    assert decide(client, token).status_code == 200
    r = decide(client, token, "REJECT", remarks="changed my mind")
    assert r.status_code == 409 and err(r) == "ALREADY_DECIDED"
    assert preview(client, token).status_code == 409
    denied = db.scalar(select(AuditEvent).where(AuditEvent.action == "HOST_DECISION_DENIED"))
    assert denied.remarks == "ALREADY_DECIDED"


def test_unknown_token_is_refused_and_audited(client, seed, db):
    r = decide(client, "x" * 43)
    assert r.status_code == 400 and err(r) == "INVALID_TOKEN"
    assert db.scalar(select(AuditEvent).where(AuditEvent.action == "HOST_DECISION_DENIED")) is not None


def test_link_expires(client, submitted, clock):
    _, token = submitted
    clock.set(2026, 12, 2, 9, 0)  # the link ends with the visit date (1 Dec)
    r = decide(client, token)
    assert r.status_code == 410 and err(r) == "TOKEN_EXPIRED"


def test_link_expires_after_configured_hours(client, walk_in, host_email, caplog, clock):
    from app.core.config import get_settings

    get_settings().host_action_link_hours = 1
    caplog.set_level(logging.INFO, logger="vams.mail")
    client.post("/api/reception/visits", json=walk_in(startTime="12:00", endTime="13:00"), headers=RECEPTION)
    token = LINK.findall(caplog.text)[0]
    clock.set(2026, 12, 1, 11, 1)
    assert err(decide(client, token)) == "TOKEN_EXPIRED"


@pytest.mark.parametrize("headers", [RECEPTION, {"X-Dev-User-Id": "adm01", "X-Dev-Roles": "admin"},
                                     {"X-Dev-User-Id": "sec01", "X-Dev-Roles": "security"}])
def test_other_signed_in_staff_cannot_use_the_link(client, submitted, headers, db):
    vid, token = submitted
    r = decide(client, token, headers=headers)
    assert r.status_code == 403 and err(r) == "NOT_ASSIGNED_HOST"
    assert db.get(Visit, vid).status == "PENDING_HOST_APPROVAL"


def test_signed_in_as_the_host_is_fine(client, submitted, db):
    vid, token = submitted
    assert decide(client, token, headers=HOST).status_code == 200
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "VISIT_APPROVED", AuditEvent.entity_id == vid))
    assert ev.data["signedIn"] is True


def test_link_dies_when_host_changes(client, submitted, db):
    vid, token = submitted
    db.add(Employee(id="E2000", name="New Host", department="Planning", active=True))
    db.flush()
    db.get(Visit, vid).host_id = "E2000"
    db.flush()
    assert err(decide(client, token)) == "NOT_ASSIGNED_HOST"


def test_link_dies_when_host_is_deactivated(client, submitted, db):
    _, token = submitted
    db.get(Employee, "E1001").active = False
    db.flush()
    assert err(decide(client, token)) == "NOT_ASSIGNED_HOST"


def test_decided_elsewhere_means_already_decided(client, submitted, db, clock):
    vid, token = submitted
    host_approve(db, Principal("E1001", "Priya Nair", frozenset({Role.HOST})), clock.now, vid)
    r = decide(client, token)
    assert r.status_code == 409 and r.json()["error"]["details"]["status"] == "APPROVED"


def test_newer_email_replaces_older_link(client, submitted, db, caplog, clock):
    from app.core.config import get_settings

    vid, old = submitted
    visit = db.get(Visit, vid)
    mail_id = enqueue(db, kind=Kind.HOST_APPROVAL_REQUEST, visit=visit, to="priya.nair@acme.example",
                      now=clock.now).id
    dispatch(db, get_settings(), clock.now, [mail_id])
    assert err(decide(client, old)) == "TOKEN_EXPIRED"
    new = LINK.findall(caplog.text)[-1]
    assert decide(client, new).status_code == 200


def test_decide_is_post_only(client, submitted):
    _, token = submitted
    assert client.get(f"/api/host-actions/decide?token={token}").status_code == 405


# ------------------------------------------------------------------ send mode safety + Graph (mocked)


def test_send_mode_refused_in_dev_and_test():
    for env in ("dev", "test"):
        with pytest.raises(RuntimeError, match="not allowed in dev or test"):
            Settings(app_env=env, auth_mode="dev", mail_mode="send").validate_for_environment()


def test_send_mode_needs_sender_and_m365(monkeypatch):
    s = Settings(app_env="prod", auth_mode="dev", mail_mode="send", pass_signing_secret="x" * 32)
    with pytest.raises(RuntimeError):
        s.validate_for_environment()


def test_default_mail_mode():
    assert Settings(app_env="dev", mail_mode=None).effective_mail_mode == "log"
    assert Settings(app_env="prod", mail_mode=None).effective_mail_mode == "off"


def _graph_settings():
    return Settings(app_env="prod", mail_mode="send", mail_sender="vams@acme.example", entra_tenant_id="t",
                    entra_client_id="c", entra_client_secret="s",  # noqa: S106 - fake
                    graph_base_url="https://graph.test/v1.0")


def test_graph_mailer_posts_sendmail():
    calls = []

    def handler(request: httpx.Request):
        calls.append(request)
        if request.url.path.endswith("/token"):
            return httpx.Response(200, json={"access_token": "AT"})
        return httpx.Response(202)

    mailer = GraphMailer(_graph_settings(), httpx.MockTransport(handler))
    mailer.send(to="h@acme.example", subject="S", html="<b>x</b>")
    sent = calls[-1]
    assert sent.url == "https://graph.test/v1.0/users/vams@acme.example/sendMail"
    assert sent.headers["authorization"] == "Bearer AT"
    body = json.loads(sent.content)
    assert body["message"]["toRecipients"] == [{"emailAddress": {"address": "h@acme.example"}}]
    assert body["message"]["body"]["contentType"] == "HTML" and body["saveToSentItems"] is False


def test_graph_mailer_reports_refusal():
    def handler(request):
        if request.url.path.endswith("/token"):
            return httpx.Response(200, json={"access_token": "AT"})
        return httpx.Response(403, json={"error": {"code": "ErrorAccessDenied"}})

    with pytest.raises(Exception) as exc:
        GraphMailer(_graph_settings(), httpx.MockTransport(handler)).send(to="h@x.y", subject="S", html="x")
    assert exc.value.code == "MAIL_SEND_FAILED"


def test_failed_send_is_recorded_for_retry(client, walk_in, host_email, db, clock):
    from app.core.config import get_settings

    get_settings().mail_mode = "off"  # register without mailing, then dispatch by hand with a failing sender
    vid = client.post("/api/reception/visits", json=walk_in(), headers=RECEPTION).json()["id"]
    visit = db.get(Visit, vid)
    mail_id = enqueue(db, kind=Kind.HOST_APPROVAL_REQUEST, visit=visit, to="priya.nair@acme.example",
                      now=clock.now).id
    settings = get_settings().model_copy(update={"mail_mode": "send"})

    def boom(**_):
        raise RuntimeError("down")

    dispatch(db, settings, clock.now, [mail_id], sender=boom)
    row = db.get(MailOutbox, mail_id)
    assert (row.status, row.attempts, row.last_error) == ("FAILED", 1, "RuntimeError")
    sent = []
    row.status = "QUEUED"
    dispatch(db, settings, clock.now, [mail_id], sender=lambda **kw: sent.append(kw))
    assert db.get(MailOutbox, mail_id).status == "SENT" and sent[0]["to"] == "priya.nair@acme.example"
    assert "Approve" in sent[0]["html"] and "/host/decision?token=" in sent[0]["html"]
