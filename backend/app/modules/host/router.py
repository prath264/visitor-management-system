"""Host portal API: the signed-in staff member's own visitor requests, and their approve / reject decision.

A host is whoever the visit names (visit.host_id = the signed-in user's id, the Entra object id synced into the
host directory). Nobody else can see or decide these here (decision D4)."""

from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError, not_found
from app.core.security import Principal, get_principal
from app.modules.audit.models import AuditEvent
from app.modules.audit.service import Action
from app.modules.visits.approvals import HOST_REJECTED_CODE, host_approve, host_reject
from app.modules.visits.host_links import revoke_links
from app.modules.visits.models import Visit, VisitStatus
from app.modules.visits.schemas import Camel, VisitOut
from app.modules.visits.service import to_out

router = APIRouter(prefix="/api/host", tags=["host"])

Db = Annotated[Session, Depends(get_db)]
Cfg = Annotated[Settings, Depends(get_settings)]
Now = Annotated[datetime, Depends(get_now)]
Me = Annotated[Principal, Depends(get_principal)]
SOURCE = "HOST_PORTAL"


class HostVisitOut(VisitOut):
    host_decision: Literal["approved", "rejected"] | None = None


class HostVisitList(Camel):
    items: list[HostVisitOut]


class HostSummary(Camel):
    pending: int
    expected_today: int
    inside_now: int
    overdue_or_no_show: int


class ApproveIn(Camel):
    remarks: str | None = None


class RejectIn(Camel):
    remarks: str


def _host_approved():
    """The visit has a host approval that no later reschedule has sent back to the host."""
    approval, later = aliased(AuditEvent), aliased(AuditEvent)
    superseded = exists().where(later.entity_type == "visit", later.entity_id == approval.entity_id,
                                later.action == Action.VISIT_RESCHEDULED, later.id > approval.id)
    return exists().where(approval.entity_type == "visit", approval.entity_id == Visit.id,
                          approval.action == Action.VISIT_APPROVED, approval.data["step"].astext == "host",
                          ~superseded)


def _host_rejected():
    return and_(Visit.status == VisitStatus.REJECTED, Visit.rejection_code == HOST_REJECTED_CODE)


def _filters(now: datetime) -> dict[str, dict]:
    S = VisitStatus
    not_started = or_(Visit.visit_date > now.date(),
                      and_(Visit.visit_date == now.date(), Visit.start_time > now.time().replace(tzinfo=None)))
    return {
        "approvals": {"pending": and_(Visit.status == S.PENDING_HOST_APPROVAL, Visit.visit_date >= now.date()),
                      "approved": _host_approved(), "rejected": _host_rejected(), "all": None},
        "visits": {"upcoming": and_(Visit.status.in_([S.APPROVED, S.PENDING_SECURITY_APPROVAL]), not_started),
                   "inside": Visit.status == S.CHECKED_IN, "completed": Visit.status == S.CHECKED_OUT,
                   "cancelled": Visit.status == S.CANCELLED, "expired": Visit.status == S.EXPIRED,
                   "no_show": Visit.status == S.NO_SHOW, "all": None},
    }


def _decisions(db: Session, visits: list[Visit]) -> dict[str, str]:
    ids = [v.id for v in visits]
    if not ids:
        return {}
    approved = set(db.scalars(select(Visit.id).where(Visit.id.in_(ids), _host_approved())).all())
    out = {v.id: "approved" for v in visits if v.id in approved}
    out.update({v.id: "rejected" for v in visits
                if v.status == VisitStatus.REJECTED and v.rejection_code == HOST_REJECTED_CODE})
    return out


def _out(v: Visit, cfg: Settings, decision: str | None) -> HostVisitOut:
    return HostVisitOut(**to_out(v, cfg).model_dump(), host_decision=decision)


def _mine(db: Session, me: Principal, visit_id: str) -> Visit:
    v = db.scalar(select(Visit).where(Visit.id == visit_id.upper(), Visit.host_id == me.user_id))
    if v is None:
        raise not_found("This request was not found, or it isn't assigned to you.")
    return v


@router.get("/summary", response_model=HostSummary, response_model_by_alias=True)
def summary(db: Db, now: Now, me: Me):
    S = VisitStatus
    today, clock = now.date(), now.time().replace(tzinfo=None)

    def count(*where) -> int:
        return db.scalar(select(func.count()).select_from(Visit).where(Visit.host_id == me.user_id, *where)) or 0

    return HostSummary(
        pending=count(Visit.status == S.PENDING_HOST_APPROVAL, Visit.visit_date >= today),
        expected_today=count(Visit.visit_date == today, Visit.status.in_([S.APPROVED, S.PENDING_SECURITY_APPROVAL])),
        inside_now=count(Visit.status == S.CHECKED_IN),
        overdue_or_no_show=count(or_(and_(Visit.status == S.CHECKED_IN,
                                          or_(Visit.visit_date < today,
                                              and_(Visit.visit_date == today, Visit.end_time < clock))),
                                     and_(Visit.status == S.NO_SHOW, Visit.visit_date == today))),
    )


@router.get("/visits", response_model=HostVisitList, response_model_by_alias=True)
def list_visits(
    db: Db, cfg: Cfg, now: Now, me: Me,
    view: Literal["approvals", "visits"] = "approvals",
    filter: str = "all",  # noqa: A002 - the query parameter name the frontend uses
    q: Annotated[str | None, Query(max_length=100)] = None,
    on_from: Annotated[date | None, Query(alias="from")] = None,
    on_to: Annotated[date | None, Query(alias="to")] = None,
):
    """view=approvals: filter pending|approved|rejected|all. view=visits: filter
    upcoming|inside|completed|cancelled|expired|no_show|all. Pending is oldest request first, the rest newest
    visit first."""
    options = _filters(now)[view]
    if filter not in options:
        raise ApiError(422, "VALIDATION_ERROR", "Unknown filter.",
                       {"fields": {"filter": f"Use one of {sorted(options)}."}})
    where = [Visit.host_id == me.user_id]
    if options[filter] is not None:
        where.append(options[filter])
    if q and q.strip():
        term = q.strip()
        like = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        where.append(or_(Visit.id == term.upper(), Visit.visitor_name.ilike(like),
                         Visit.visitor_company.ilike(like)))
    if on_from:
        where.append(Visit.visit_date >= on_from)
    if on_to:
        where.append(Visit.visit_date <= on_to)
    stmt = select(Visit).where(*where)
    if view == "approvals" and filter == "pending":
        stmt = stmt.order_by(Visit.created_at, Visit.id)
    else:
        stmt = stmt.order_by(Visit.visit_date.desc(), Visit.start_time.desc(), Visit.id.desc())
    rows = list(db.scalars(stmt.limit(200)).all())
    decisions = _decisions(db, rows)
    return HostVisitList(items=[_out(v, cfg, decisions.get(v.id)) for v in rows])


@router.get("/visits/{visit_id}", response_model=HostVisitOut, response_model_by_alias=True)
def get_visit(visit_id: str, db: Db, cfg: Cfg, me: Me):
    v = _mine(db, me, visit_id)
    return _out(v, cfg, _decisions(db, [v]).get(v.id))


@router.post("/visits/{visit_id}/approve", response_model=HostVisitOut, response_model_by_alias=True)
def approve(visit_id: str, body: ApproveIn, db: Db, cfg: Cfg, now: Now, me: Me):
    v = host_approve(db, me, now, visit_id, remarks=(body.remarks or "").strip() or None, source=SOURCE,
                     commit=False)
    revoke_links(db, v.id, now)  # the email's Approve / Reject links are spent too
    db.commit()
    db.refresh(v)
    return _out(v, cfg, "approved")


@router.post("/visits/{visit_id}/reject", response_model=HostVisitOut, response_model_by_alias=True)
def reject(visit_id: str, body: RejectIn, db: Db, cfg: Cfg, now: Now, me: Me):
    v = host_reject(db, me, now, visit_id, remarks=body.remarks, source=SOURCE, commit=False)
    revoke_links(db, v.id, now)
    db.commit()
    db.refresh(v)
    return _out(v, cfg, "rejected")
