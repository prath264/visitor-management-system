"""Approval steps shared by the portals. Prath decision D4: only the host approves the host step,
nobody approves or rejects it on the host's behalf. The host portal API (not built yet) calls
host_approve; reception can only remind the host."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, not_found
from app.core.security import Principal
from app.modules.audit.service import Action, record
from app.modules.locations.policy import parse_policy
from app.modules.passes.tokens import new_pass_id
from app.modules.visits.models import Visit, VisitStatus


def set_status(visit: Visit, status: VisitStatus, now: datetime) -> str:
    old = visit.status
    visit.status = status
    visit.status_changed_at = now
    return old


def issue_pass(db: Session, actor: Principal, now: datetime, visit: Visit, source: str) -> None:
    visit.pass_id = new_pass_id()
    visit.pass_issued_at = now
    record(db, actor=actor, action=Action.PASS_ISSUED, entity_type="visit", entity_id=visit.id, at=now,
           source=source, location_id=visit.location_id, new_status=visit.status,
           data={"passId": visit.pass_id})


def revoke_pass(visit: Visit) -> str | None:
    """The pass stops working at the gate. Returns the revoked pass id, if there was one."""
    revoked = visit.pass_id
    visit.pass_id, visit.pass_issued_at = None, None
    return revoked


def _host_pending_visit(db: Session, actor: Principal, now: datetime, visit_id: str, verb: str) -> Visit:
    visit = db.scalar(select(Visit).where(Visit.id == visit_id.upper()).with_for_update(of=Visit))
    # Only the named host may decide; anyone else sees the visit as missing.
    if visit is None or visit.host_id != actor.user_id:
        raise not_found("We could not find this visit.")
    if visit.status != VisitStatus.PENDING_HOST_APPROVAL:
        raise ApiError(409, "INVALID_STATE", f"Only a visit waiting for host approval can be {verb}.")
    if visit.visit_date < now.date():
        raise ApiError(409, "INVALID_STATE", "This visit date has passed.")
    return visit


def host_approve(db: Session, actor: Principal, now: datetime, visit_id: str, *, remarks: str | None = None,
                 source: str = "HOST_PORTAL", commit: bool = True, data: dict | None = None) -> Visit:
    visit = _host_pending_visit(db, actor, now, visit_id, "approved")
    # The rules the visit was registered under, not whatever the location's policy says today.
    policy = parse_policy(visit.policy_version.rules)
    new = VisitStatus.PENDING_SECURITY_APPROVAL if policy.security_approval_required else VisitStatus.APPROVED
    old = set_status(visit, new, now)
    record(db, actor=actor, action=Action.VISIT_APPROVED, entity_type="visit", entity_id=visit.id, at=now,
           source=source, location_id=visit.location_id, old_status=old, new_status=new, remarks=remarks,
           data={"step": "host", **(data or {})})
    if new == VisitStatus.APPROVED:
        issue_pass(db, actor, now, visit, source)
    if commit:
        db.commit()
        db.refresh(visit)
    return visit


HOST_REJECTED_CODE = "REJ-04"  # "Host Rejected" (doc 16)


def host_reject(db: Session, actor: Principal, now: datetime, visit_id: str, *, remarks: str,
                source: str = "HOST_PORTAL", commit: bool = True, data: dict | None = None) -> Visit:
    """The named host rejects. The remarks are the shareable reason the visitor sees (decision D3)."""
    if not remarks or not remarks.strip():
        raise ApiError(422, "VALIDATION_ERROR", "Give a reason for rejecting.", {"fields": {"remarks": "Required."}})
    visit = _host_pending_visit(db, actor, now, visit_id, "rejected")
    old = set_status(visit, VisitStatus.REJECTED, now)
    visit.rejection_code, visit.rejection_remarks = HOST_REJECTED_CODE, remarks.strip()
    revoke_pass(visit)
    record(db, actor=actor, action=Action.VISIT_REJECTED, entity_type="visit", entity_id=visit.id, at=now,
           source=source, location_id=visit.location_id, old_status=old, new_status=VisitStatus.REJECTED,
           reason_code=HOST_REJECTED_CODE, remarks=visit.rejection_remarks, data={"step": "host", **(data or {})})
    if commit:
        db.commit()
        db.refresh(visit)
    return visit
