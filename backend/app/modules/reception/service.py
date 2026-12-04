"""Reception desk business logic: dashboard figures, walk-in registration, on-behalf decisions,
check-in and check-out. Every state change writes an append-only audit event."""

import hashlib
from datetime import date, datetime, timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.clock import local_tz
from app.core.config import Settings
from app.core.errors import ApiError, not_found
from app.core.security import Principal, location_forbidden
from app.modules.audit.models import AuditEvent
from app.modules.audit.service import Action, record
from app.modules.notifications import service as mail
from app.modules.passes.tokens import parse_token
from app.modules.reception.schemas import (
    ActivityItem,
    CheckInIn,
    GateIn,
    SecurityApproveIn,
    SecurityRejectIn,
    Stats,
    Summary,
    TrendPoint,
)
from app.modules.visits.approvals import issue_pass, revoke_pass, set_status
from app.modules.visits.models import HOLD_IDENTITY_REVIEW, NOT_GOING_AHEAD, PENDING, Channel, Visit, VisitStatus
from app.modules.visits.registration import check_new_visit, first_status, purpose_text
from app.modules.visits.schemas import WalkInIn
from app.modules.visits.service import next_request_id

SOURCE = "RECEPTION_DESK"


def _local_date(col, tz: str):
    return func.date(func.timezone(tz, col))


# ---------------------------------------------------------------- dashboard


def summary(db: Session, settings: Settings, now: datetime, location_ids: list[str] | None) -> Summary:
    """location_ids: the locations to count (None = all, for admin)."""
    tz = settings.timezone
    today = now.date()
    month_start = today.replace(day=1)
    loc = [] if location_ids is None else [Visit.location_id.in_(location_ids)]

    def count(*where) -> int:
        return db.scalar(select(func.count()).select_from(Visit).where(*loc, *where)) or 0

    stats = Stats(
        expected_today=count(Visit.visit_date == today, Visit.status.not_in(NOT_GOING_AHEAD)),
        currently_inside=count(Visit.status == VisitStatus.CHECKED_IN),
        pending_approvals=count(Visit.status.in_(PENDING), Visit.visit_date >= today),
        completed_today=count(Visit.status == VisitStatus.CHECKED_OUT,
                              _local_date(Visit.checked_out_at, tz) == today),
        total_this_month=count(Visit.visit_date >= month_start, Visit.visit_date <= today,
                               Visit.status.not_in(NOT_GOING_AHEAD)),
    )

    first = today - timedelta(days=6)
    day = _local_date(Visit.checked_in_at, tz)
    rows = db.execute(
        select(day, func.count()).where(*loc, Visit.checked_in_at.is_not(None), day >= first, day <= today)
        .group_by(day)
    ).all()
    by_day = {d: n for d, n in rows}
    trend = []
    for i in range(7):
        d = first + timedelta(days=i)
        trend.append(TrendPoint(date=d.strftime("%d %b").lstrip("0"), iso_date=d, visitors=by_day.get(d, 0)))

    return Summary(stats=stats, visitor_trend=trend, recent_activity=recent_activity(db, settings, location_ids))


_ACTIVITY = {Action.CHECKED_IN: "checked_in", Action.CHECKED_OUT: "checked_out",
             Action.VISIT_REGISTERED: "pending"}


def recent_activity(db: Session, settings: Settings, location_ids: list[str] | None,
                    limit: int = 6) -> list[ActivityItem]:
    q = (
        select(AuditEvent, Visit.visitor_name, Visit.purpose)
        .join(Visit, and_(AuditEvent.entity_type == "visit", AuditEvent.entity_id == Visit.id))
        .where(AuditEvent.action.in_(list(_ACTIVITY)))
        .order_by(AuditEvent.at.desc(), AuditEvent.id.desc())
        .limit(limit)
    )
    if location_ids is not None:
        q = q.where(Visit.location_id.in_(location_ids))
    items = []
    for ev, name, purpose in db.execute(q).all():
        at = ev.at.astimezone(local_tz())
        items.append(ActivityItem(id=str(ev.id), visit_id=ev.entity_id, name=name, purpose=purpose,
                                  time=at.strftime("%I:%M %p").lstrip("0"), at=at, status=_ACTIVITY[ev.action]))
    return items


# ---------------------------------------------------------------- lists


def list_visits(db: Session, *, on: date | None, statuses: list[str], q: str | None, location_ids: list[str] | None,
                page: int, page_size: int) -> tuple[list[Visit], int]:
    where = []
    if on:
        where.append(Visit.visit_date == on)
    if statuses:
        bad = [s for s in statuses if s not in VisitStatus.__members__]
        if bad:
            raise ApiError(422, "VALIDATION_ERROR", f"Unknown status: {', '.join(bad)}.")
        where.append(Visit.status.in_(statuses))
    if location_ids is not None:
        where.append(Visit.location_id.in_(location_ids))
    if q:
        term = q.strip()
        escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        like = f"%{escaped}%"
        where.append(or_(Visit.id == term.upper(), Visit.visitor_name.ilike(like),
                         Visit.visitor_mobile.like(like), Visit.visitor_company.ilike(like)))
    total = db.scalar(select(func.count()).select_from(Visit).where(*where)) or 0
    rows = db.scalars(
        select(Visit).where(*where).order_by(Visit.visit_date.desc(), Visit.start_time, Visit.id)
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    return list(rows), total


def expected_today(db: Session, now: datetime, location_ids: list[str] | None) -> list[Visit]:
    where = [Visit.visit_date == now.date(), Visit.status.not_in(NOT_GOING_AHEAD)]
    if location_ids is not None:
        where.append(Visit.location_id.in_(location_ids))
    return list(db.scalars(select(Visit).where(*where).order_by(Visit.start_time, Visit.id)).all())


def get_visit(db: Session, visit_id: str, *, lock: bool = False) -> Visit:
    q = select(Visit).where(Visit.id == visit_id.upper())
    if lock:
        q = q.with_for_update(of=Visit)
    v = db.scalar(q)
    if v is None:
        raise not_found("We could not find this visit.")
    return v


def get_visit_for(db: Session, actor: Principal, visit_id: str, *, lock: bool = False) -> Visit:
    """A visit the actor may see. Visits at other locations look the same as missing ones."""
    v = get_visit(db, visit_id, lock=lock)
    if not actor.can_access(v.location_id):
        raise not_found("We could not find this visit.")
    return v


# ---------------------------------------------------------------- walk-in


def register_walk_in(db: Session, settings: Settings, actor: Principal, now: datetime, data: WalkInIn) -> Visit:
    if not actor.can_access(data.location_id):
        raise location_forbidden()
    location, policy_row, policy = check_new_visit(db, settings, now, data, walk_in=True)
    status = first_status(policy)

    visit = Visit(
        id=next_request_id(db, now), status=status, visit_type=data.visit_type, channel=Channel.RECEPTION,
        location_id=location.id, policy_version_id=policy_row.id, building=data.building, gate=data.gate,
        visitor_name=data.full_name, visitor_mobile=data.mobile, visitor_email=data.email,
        visitor_company=data.company, photo_key=data.photo_key, host_id=data.host_id,
        purpose=purpose_text(data),
        visit_date=data.date, start_time=data.start_time, end_time=data.end_time, remarks=data.remarks,
        created_at=now, created_by=actor.user_id, status_changed_at=now,
    )
    db.add(visit)
    db.flush()
    record(db, actor=actor, action=Action.VISIT_REGISTERED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=location.id, new_status=status,
           data={"channel": Channel.RECEPTION, "policyVersion": policy_row.version})
    if status == VisitStatus.APPROVED:
        _issue_pass(db, actor, now, visit)
    # Host approval email + visitor receipt, sent after the commit (transactional outbox).
    mail.on_visit_registered(db, visit, now)
    db.commit()
    db.refresh(visit)
    return visit


# ---------------------------------------------------------------- decisions


def _set_status(visit: Visit, status: VisitStatus, now: datetime) -> str:
    return set_status(visit, status, now)


def _issue_pass(db: Session, actor: Principal, now: datetime, visit: Visit) -> None:
    issue_pass(db, actor, now, visit, SOURCE)


# Only the host approves or rejects the host step (Prath decisions D3, D4): reception has no on-behalf
# approve or reject, and can only remind the host.
# The security step is decided by a security officer at their own location (Lord finding #4).


def _pending_security(db: Session, actor: Principal, now: datetime, visit_id: str) -> Visit:
    visit = get_visit_for(db, actor, visit_id, lock=True)
    if visit.status != VisitStatus.PENDING_SECURITY_APPROVAL:
        raise ApiError(409, "INVALID_STATE", "Only a visit waiting for security approval can be decided here.")
    if visit.visit_date < now.date():
        raise ApiError(409, "INVALID_STATE", "This visit date has passed.")
    return visit


def security_approve(db: Session, actor: Principal, now: datetime, visit_id: str, body: SecurityApproveIn) -> Visit:
    visit = _pending_security(db, actor, now, visit_id)
    old = _set_status(visit, VisitStatus.APPROVED, now)
    record(db, actor=actor, action=Action.VISIT_APPROVED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=VisitStatus.APPROVED,
           remarks=body.remarks, data={"step": "security"})
    _issue_pass(db, actor, now, visit)
    db.commit()
    db.refresh(visit)
    return visit


def security_reject(db: Session, actor: Principal, now: datetime, visit_id: str, body: SecurityRejectIn) -> Visit:
    visit = _pending_security(db, actor, now, visit_id)
    old = _set_status(visit, VisitStatus.REJECTED, now)
    visit.rejection_code, visit.rejection_remarks = body.code, body.remarks
    revoke_pass(visit)
    record(db, actor=actor, action=Action.VISIT_REJECTED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=VisitStatus.REJECTED,
           reason_code=body.code, remarks=body.remarks, data={"step": "security"})
    db.commit()
    db.refresh(visit)
    return visit


# ---------------------------------------------------------------- gate


def _fingerprint(token: str) -> str:
    """Identifies a scanned token in the audit log without storing the token itself."""
    return hashlib.sha256(token.encode()).hexdigest()[:16]


def _resolve(db: Session, settings: Settings, actor: Principal, now: datetime, body: GateIn,
             denied_action: str) -> tuple[Visit, str | None]:
    """Find and lock the visit. Returns (visit, error code if the token itself is unusable).

    A forged or unreadable QR and an unknown Request ID are refused and logged (Lord finding #5),
    so repeated attempts at a gate show up in the audit history.
    """
    method = "QR" if body.pass_token else "REQUEST_ID"
    if body.request_id:
        visit_id, pass_id = body.request_id, None
    else:
        parsed = parse_token(settings.pass_signing_secret.get_secret_value(), body.pass_token or "")
        if parsed is None:
            record(db, actor=actor, action=denied_action, entity_type="pass", entity_id="invalid", at=now,
                   source=SOURCE, reason_code="REJ-12", remarks="INVALID_PASS",
                   data={"method": method, "tokenFingerprint": _fingerprint(body.pass_token or "")})
            db.commit()
            raise ApiError(400, "INVALID_PASS", "This QR code is not a valid VAMS pass.")
        visit_id, pass_id = parsed
    q = select(Visit).where(Visit.id == visit_id.upper()).with_for_update(of=Visit)
    visit = db.scalar(q)
    if visit is None:
        record(db, actor=actor, action=denied_action, entity_type="visit", entity_id=visit_id[:64], at=now,
               source=SOURCE, reason_code="REJ-12", remarks="NOT_FOUND", data={"method": method})
        db.commit()
        raise not_found("We could not find this visit.")
    if pass_id is not None and visit.pass_id != pass_id:
        return visit, "PASS_REVOKED"
    return visit, None


_DENY_MESSAGES = {
    "PASS_REVOKED": "This pass has been replaced or revoked.",
    "NOT_APPROVED": "This visit is not approved yet.",
    "ALREADY_CHECKED_IN": "This visitor is already checked in.",
    "PASS_USED": "This pass has already been used. Passes are single entry.",
    "PASS_NOT_VALID": "This visit is not valid for entry.",
    "WRONG_DATE": "This pass is not for today.",
    "TOO_EARLY": "It is too early to check in for this visit.",
    "VISIT_WINDOW_ENDED": "The booked visit time has ended.",
    "WRONG_LOCATION": "This pass is for a different Acme location. Entry is not allowed here.",
    "ALREADY_CHECKED_OUT": "This visitor has already checked out.",
    "ON_HOLD": "This visitor is on hold for identity review. Do not admit.",
    "IDENTITY_FAILED": "The visitor's identity could not be verified. Entry is not allowed.",
    "NOT_CHECKED_IN": "This visitor has not checked in.",
}

# Master doc s.16 codes for refused entries.
_DENY_CODES = {"TOO_EARLY": "REJ-07", "VISIT_WINDOW_ENDED": "REJ-07", "WRONG_DATE": "REJ-07",
               "WRONG_LOCATION": "REJ-06", "IDENTITY_FAILED": "REJ-03"}


def _check_in_problem(visit: Visit, settings: Settings, now: datetime) -> str | None:
    s = visit.status
    if s in PENDING:
        return "NOT_APPROVED"
    if s == VisitStatus.CHECKED_IN:
        return "ALREADY_CHECKED_IN"
    if s == VisitStatus.CHECKED_OUT:
        return "PASS_USED"
    if s == VisitStatus.ON_HOLD:
        return "ON_HOLD"
    if s != VisitStatus.APPROVED or not visit.pass_id:
        return "PASS_NOT_VALID"
    if visit.visit_date != now.date():
        return "WRONG_DATE"
    start = datetime.combine(visit.visit_date, visit.start_time, now.tzinfo)
    end = datetime.combine(visit.visit_date, visit.end_time, now.tzinfo)
    if now < start - timedelta(minutes=settings.early_checkin_minutes):
        return "TOO_EARLY"
    if now > end:
        return "VISIT_WINDOW_ENDED"
    return None


def _deny(db: Session, actor: Principal, now: datetime, visit: Visit, code: str,
          action: str = Action.CHECK_IN_DENIED) -> ApiError:
    """Release the lock, keep an audit record of the refused entry or exit, and return the error to raise."""
    visit_id, location_id, status = visit.id, visit.location_id, visit.status
    db.rollback()
    record(db, actor=actor, action=action, entity_type="visit", entity_id=visit_id, at=now,
           source=SOURCE, location_id=location_id, old_status=status, new_status=status,
           reason_code=_DENY_CODES.get(code, "REJ-12"),
           remarks=code)
    db.commit()
    return ApiError(409, code, _DENY_MESSAGES[code])


def check_in(db: Session, settings: Settings, actor: Principal, now: datetime, body: CheckInIn) -> Visit:
    visit, token_problem = _resolve(db, settings, actor, now, body, Action.CHECK_IN_DENIED)
    # Wrong location first (UC-01 exceptions, s.25.10): a desk only admits visitors to its own site.
    location_problem = None if actor.can_access(visit.location_id) else "WRONG_LOCATION"
    problem = location_problem or token_problem or _check_in_problem(visit, settings, now)
    if not problem and body.identity_check == "FAIL":
        problem = "IDENTITY_FAILED"
    if problem:
        raise _deny(db, actor, now, visit, problem)
    if body.identity_check == "MANUAL_REVIEW":
        raise _hold_for_identity_review(db, actor, now, visit, body)
    old = _set_status(visit, VisitStatus.CHECKED_IN, now)
    visit.checked_in_at, visit.checked_in_by = now, actor.user_id
    record(db, actor=actor, action=Action.CHECKED_IN, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=VisitStatus.CHECKED_IN,
           remarks=body.remarks, data={"method": "QR" if body.pass_token else "REQUEST_ID",
                                       "identityCheck": body.identity_check})
    db.commit()
    db.refresh(visit)
    return visit


def _hold_for_identity_review(db: Session, actor: Principal, now: datetime, visit: Visit, body: CheckInIn) -> ApiError:
    """Prath decision D1: an identity check that needs manual review puts the visit ON_HOLD with no
    check-in. Who may release a hold is not decided yet, so there is no release action."""
    old = _set_status(visit, VisitStatus.ON_HOLD, now)
    visit.hold_reason, visit.held_at, visit.held_by = HOLD_IDENTITY_REVIEW, now, actor.user_id
    record(db, actor=actor, action=Action.VISIT_HELD, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=VisitStatus.ON_HOLD,
           reason_code=HOLD_IDENTITY_REVIEW, remarks=body.remarks,
           data={"method": "QR" if body.pass_token else "REQUEST_ID", "identityCheck": body.identity_check})
    db.commit()
    return ApiError(409, "ON_HOLD", "Identity needs manual review. The visitor is on hold: do not admit.")


def check_out(db: Session, settings: Settings, actor: Principal, now: datetime, body: GateIn) -> Visit:
    visit, token_problem = _resolve(db, settings, actor, now, body, Action.CHECK_OUT_DENIED)
    if not actor.can_access(visit.location_id):
        problem = "WRONG_LOCATION"
    elif token_problem:
        problem = token_problem
    elif visit.status == VisitStatus.CHECKED_OUT:
        problem = "ALREADY_CHECKED_OUT"
    elif visit.status != VisitStatus.CHECKED_IN:
        problem = "NOT_CHECKED_IN"
    else:
        problem = None
    if problem:
        raise _deny(db, actor, now, visit, problem, Action.CHECK_OUT_DENIED)
    old = _set_status(visit, VisitStatus.CHECKED_OUT, now)
    visit.checked_out_at, visit.checked_out_by = now, actor.user_id
    record(db, actor=actor, action=Action.CHECKED_OUT, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, old_status=old, new_status=VisitStatus.CHECKED_OUT,
           remarks=body.remarks, data={"method": "QR" if body.pass_token else "REQUEST_ID"})
    db.commit()
    db.refresh(visit)
    return visit


def reprint_pass(db: Session, actor: Principal, now: datetime, visit_id: str) -> Visit:
    """Reception reprints or resends a valid pass. Audited, because the token admits the visitor."""
    visit = get_visit_for(db, actor, visit_id)
    if visit.status != VisitStatus.APPROVED or not visit.pass_id:
        raise ApiError(409, "INVALID_STATE", "Only an approved visit with a current pass can be reprinted.")
    record(db, actor=actor, action=Action.PASS_REPRINTED, entity_type="visit", entity_id=visit.id, at=now,
           source=SOURCE, location_id=visit.location_id, new_status=visit.status, data={"passId": visit.pass_id})
    db.commit()
    return visit
