"""Host decides a visit from the Approve / Reject link in the email (no sign-in needed: the link is the key).

Checks, in order: the token is known, unused, not replaced and not expired; it was issued for this visit's
current host; that host is still an active employee; if the browser also carries a staff session, it is the
same person; and the visit is still waiting for host approval. Reception, security and admin can never
decide here, because only the host's own link works and a different signed-in person is refused.
"""

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import Principal, Role
from app.modules.audit.service import record
from app.modules.directory.models import Employee
from app.modules.notifications import service as mail
from app.modules.notifications.models import HostActionToken
from app.modules.notifications.templates import mask_mobile
from app.modules.visits.approvals import host_approve, host_reject
from app.modules.visits.host_links import find_token, hash_token
from app.modules.visits.models import Visit, VisitStatus
from app.modules.visits.schemas import Camel, hhmm

SOURCE = "HOST_EMAIL"
ANONYMOUS = Principal(user_id="anonymous", name="Email link (not identified)")


class TokenIn(Camel):
    token: str = Field(min_length=1, max_length=100)


class DecideIn(TokenIn):
    decision: Literal["APPROVE", "REJECT"]
    remarks: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _remarks(self):
        self.remarks = (self.remarks or "").strip() or None
        if self.decision == "REJECT" and (not self.remarks or len(self.remarks) < 3):
            raise ValueError("Give a reason for rejecting (the visitor will see it).")
        return self


class VisitorBrief(Camel):
    name: str
    company: str | None
    mobile: str


class HostBrief(Camel):
    id: str
    name: str


class PreviewOut(Camel):
    request_id: str
    status: str
    visit_type: str
    visitor: VisitorBrief
    host: HostBrief
    location: str
    building: str | None
    gate: str | None
    date: str
    start_time: str
    end_time: str
    purpose: str
    remarks: str | None
    goods: list[dict] = []
    expires_at: datetime


class DecideOut(Camel):
    decision: str
    request_id: str
    status: str
    message: str


def _not_host() -> ApiError:
    return ApiError(403, "NOT_ASSIGNED_HOST", "Only the host named on this visit can decide it.")


def _check(db: Session, token: str, now: datetime, session_user: str | None, *, lock: bool):
    row = find_token(db, token, now, lock=lock)
    q = select(Visit).where(Visit.id == row.visit_id)
    visit = db.scalar(q.with_for_update(of=Visit) if lock else q)
    host = db.get(Employee, row.host_id)
    if visit is None or visit.host_id != row.host_id or host is None or not host.active:
        raise _not_host()
    if session_user is not None and session_user != row.host_id:
        raise _not_host()
    if visit.status != VisitStatus.PENDING_HOST_APPROVAL:
        raise ApiError(409, "ALREADY_DECIDED", "This visit is no longer waiting for your approval.",
                       {"status": visit.status})
    if visit.visit_date < now.date():
        raise ApiError(410, "TOKEN_EXPIRED", "This visit date has passed.")
    return row, visit, host


def preview(db: Session, token: str, now: datetime, session_user: str | None) -> PreviewOut:
    row, v, host = _check(db, token, now, session_user, lock=False)
    return PreviewOut(
        request_id=v.id, status=v.status, visit_type=v.visit_type,
        visitor=VisitorBrief(name=v.visitor_name, company=v.visitor_company, mobile=mask_mobile(v.visitor_mobile)),
        host=HostBrief(id=host.id, name=host.name), location=v.location.name, building=v.building, gate=v.gate,
        date=v.visit_date.isoformat(), start_time=hhmm(v.start_time), end_time=hhmm(v.end_time),
        purpose=v.purpose, remarks=v.remarks, goods=[], expires_at=row.expires_at)


def decide(db: Session, settings: Settings, body: DecideIn, now: datetime,
           session_user: str | None) -> tuple[DecideOut, list[int]]:
    try:
        row, visit, host = _check(db, body.token, now, session_user, lock=True)
    except ApiError as err:
        _audit_refusal(db, body, now, err)
        raise
    actor = Principal(user_id=host.id, name=host.name, roles=frozenset({Role.HOST}))
    data = {"linkId": row.id, "signedIn": session_user is not None}
    if body.decision == "APPROVE":
        visit = host_approve(db, actor, now, visit.id, remarks=body.remarks, source=SOURCE, commit=False, data=data)
        message = "Thank you. The visit is approved."
        if visit.status == VisitStatus.PENDING_SECURITY_APPROVAL:
            message = "Thank you. The visit is approved by you and now waits for security approval."
    else:
        visit = host_reject(db, actor, now, visit.id, remarks=body.remarks or "", source=SOURCE, commit=False,
                            data=data)
        message = "The visit is rejected. The visitor will see your reason."
    row.used_at, row.used_decision = now, body.decision
    ids = [mail.enqueue(db, kind=mail.Kind.HOST_DECISION_CONFIRMATION, visit=visit, to=host.email, now=now,
                        context=body.decision).id]
    db.commit()
    return DecideOut(decision=body.decision, request_id=visit.id, status=visit.status, message=message), ids


def _audit_refusal(db: Session, body: DecideIn, now: datetime, err: ApiError) -> None:
    """Keep a record of every refused decision (wrong host, reused or expired link, unknown token)."""
    db.rollback()
    t = db.scalar(select(HostActionToken).where(HostActionToken.token_hash == hash_token(body.token)))
    record(db, actor=ANONYMOUS, action="HOST_DECISION_DENIED", entity_type="visit",
           entity_id=t.visit_id if t else "-", at=now, source=SOURCE, reason_code=None, remarks=err.code,
           data={"decision": body.decision, "linkId": t.id if t else None})
    db.commit()
