"""Visitor portal: submit a visit request, see my visits, cancel or reschedule. The visitor is identified only by
the mobile number in their OTP token; every query is limited to that number."""

from datetime import date, datetime, time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError, not_found
from app.modules.audit.service import Action, record
from app.modules.locations.policy import parse_policy, validate_schedule
from app.modules.locations.service import current_policy
from app.modules.notifications import service as mail
from app.modules.visitor.tokens import visitor_actor
from app.modules.visits.approvals import issue_pass, revoke_pass, set_status
from app.modules.visits.host_links import revoke_links
from app.modules.visits.models import PENDING, Channel, Visit, VisitStatus
from app.modules.visits.registration import check_new_visit, field_errors, first_status, purpose_text, raise_if_errors
from app.modules.visits.schemas import VisitIn
from app.modules.visits.service import next_request_id

SOURCE = "VISITOR_WEB"
# A visit the visitor may still cancel or move: not decided against, not started.
CHANGEABLE = (*PENDING, VisitStatus.APPROVED)


def submit(db: Session, settings: Settings, now: datetime, mobile: str, data: VisitIn) -> Visit:
    location, policy_row, policy = check_new_visit(db, settings, now, data, walk_in=False)
    status = first_status(policy)
    actor = visitor_actor(mobile, data.full_name)
    visit = Visit(
        id=next_request_id(db, now), status=status, visit_type=data.visit_type, channel=Channel.VISITOR_WEB,
        location_id=location.id, policy_version_id=policy_row.id, building=data.building, gate=data.gate,
        visitor_name=data.full_name, visitor_mobile=mobile, visitor_email=data.email,
        visitor_company=data.company, photo_key=data.photo_key, host_id=data.host_id, purpose=purpose_text(data),
        visit_date=data.date, start_time=data.start_time, end_time=data.end_time, remarks=data.remarks,
        created_at=now, created_by=actor.user_id, status_changed_at=now,
    )
    db.add(visit)
    db.flush()
    record(db, actor=actor, action=Action.VISIT_REGISTERED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=location.id, new_status=status,
           data={"channel": Channel.VISITOR_WEB, "policyVersion": policy_row.version})
    if status == VisitStatus.APPROVED:
        issue_pass(db, actor, now, visit, SOURCE)
    # Host approval email + visitor receipt, dispatched after the commit (transactional outbox).
    mail.skip_queued_host_requests(db, visit.id)  # mail for the old time must not go out next to the new one
    mail.on_visit_registered(db, visit, now)
    db.commit()
    db.refresh(visit)
    return visit


def my_visits(db: Session, mobile: str, limit: int = 100) -> list[Visit]:
    q = (select(Visit).where(Visit.visitor_mobile == mobile)
         .order_by(Visit.created_at.desc(), Visit.id.desc()).limit(limit))
    return list(db.scalars(q).all())


def my_visit(db: Session, mobile: str, visit_id: str, *, lock: bool = False) -> Visit:
    q = select(Visit).where(Visit.id == visit_id.upper(), Visit.visitor_mobile == mobile)
    if lock:
        q = q.with_for_update(of=Visit)
    v = db.scalar(q)
    if v is None:  # someone else's visit looks the same as a missing one
        raise not_found("We could not find this visit.")
    return v


def _changeable(visit: Visit, now: datetime, verb: str) -> None:
    started = datetime.combine(visit.visit_date, visit.start_time, now.tzinfo) <= now
    if visit.status not in CHANGEABLE or started:
        raise ApiError(409, "INVALID_STATE",
                       f"This visit has already started or closed, so it can no longer be {verb}.")


def _reason(reason: str | None) -> str:
    text = (reason or "").strip()
    if not text:
        raise ApiError(422, "VALIDATION_ERROR", "Please give a reason.", {"fields": {"reason": "Required."}})
    return text[:500]


def cancel(db: Session, now: datetime, mobile: str, visit_id: str, reason: str | None) -> Visit:
    text = _reason(reason)
    visit = my_visit(db, mobile, visit_id, lock=True)
    _changeable(visit, now, "cancelled")
    old = set_status(visit, VisitStatus.CANCELLED, now)
    revoked = revoke_pass(visit)
    revoke_links(db, visit.id, now)  # and the host's Approve / Reject links
    record(db, actor=visitor_actor(mobile, visit.visitor_name), action=Action.VISIT_CANCELLED, entity_type="visit",
           entity_id=visit.id, at=now, source=SOURCE, location_id=visit.location_id, old_status=old,
           new_status=VisitStatus.CANCELLED, remarks=text, data={"revokedPassId": revoked} if revoked else None)
    db.commit()
    db.refresh(visit)
    return visit


def reschedule(db: Session, settings: Settings, now: datetime, mobile: str, visit_id: str, *, new_date: date,
               start: time, end: time, reason: str | None) -> Visit:
    """Approval runs again for the new time (doc 11, 25.9): the old pass and the host's old links stop working,
    and the host gets a new approval email. Checked against the location's current policy."""
    text = _reason(reason)
    visit = my_visit(db, mobile, visit_id, lock=True)
    _changeable(visit, now, "rescheduled")
    policy_row = current_policy(db, visit.location_id)
    if policy_row is None:
        raise ApiError(409, "INVALID_STATE", "This location is not taking visits right now.")
    policy = parse_policy(policy_row.rules)
    raise_if_errors({**field_errors(db, settings, policy, visit, email=visit.visitor_email,
                                  company=visit.visitor_company, walk_in=False),
                     **validate_schedule(new_date, start, end, policy, now)})

    actor = visitor_actor(mobile, visit.visitor_name)
    before = {"date": visit.visit_date.isoformat(), "startTime": visit.start_time.strftime("%H:%M"),
              "endTime": visit.end_time.strftime("%H:%M")}
    new_status = first_status(policy)
    old = set_status(visit, new_status, now)
    revoked = revoke_pass(visit)
    revoke_links(db, visit.id, now)
    visit.visit_date, visit.start_time, visit.end_time = new_date, start, end
    visit.policy_version_id = policy_row.id
    record(db, actor=actor, action=Action.VISIT_RESCHEDULED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=new_status, remarks=text,
           data={"from": before, "to": {"date": new_date.isoformat(), "startTime": start.strftime("%H:%M"),
                                        "endTime": end.strftime("%H:%M")},
                 "policyVersion": policy_row.version, **({"revokedPassId": revoked} if revoked else {})})
    if new_status == VisitStatus.APPROVED:
        issue_pass(db, actor, now, visit, SOURCE)
    mail.skip_queued_host_requests(db, visit.id)  # mail for the old time must not go out next to the new one
    mail.on_visit_registered(db, visit, now)
    db.commit()
    db.refresh(visit)
    return visit
