from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.security import Principal, location_forbidden, reception_staff, security_officer
from app.modules.audit.service import Action, record
from app.modules.notifications import service as mail
from app.modules.notifications.dispatch import dispatch_after_commit
from app.modules.reception import service
from app.modules.reception.schemas import (
    CheckInIn,
    GateIn,
    PhotoOut,
    SecurityApproveIn,
    SecurityRejectIn,
    Summary,
)
from app.modules.storage.photos import save_upload
from app.modules.visits.schemas import VisitOut, VisitPage, WalkInIn
from app.modules.visits.service import to_out

router = APIRouter(prefix="/api/reception", tags=["reception"])

Db = Annotated[Session, Depends(get_db)]
Cfg = Annotated[Settings, Depends(get_settings)]
Now = Annotated[datetime, Depends(get_now)]
Staff = Annotated[Principal, Depends(reception_staff)]
Security = Annotated[Principal, Depends(security_officer)]
LocationQ = Annotated[str | None, Query(alias="locationId", max_length=32)]


def _scope(actor: Principal, location_id: str | None) -> list[str] | None:
    """Locations a read may cover: the one asked for (if the actor is assigned to it), else all of theirs."""
    if location_id:
        if not actor.can_access(location_id):
            raise location_forbidden()
        return [location_id]
    return None if actor.location_ids is None else sorted(actor.location_ids)


@router.get("/summary", response_model=Summary, response_model_by_alias=True)
def get_summary(db: Db, cfg: Cfg, now: Now, actor: Staff, location_id: LocationQ = None):
    """Dashboard: stats, last-7-days trend and recent activity (replaces mock/reception.js)."""
    return service.summary(db, cfg, now, _scope(actor, location_id))


@router.get("/expected", response_model=list[VisitOut], response_model_by_alias=True)
def get_expected(db: Db, cfg: Cfg, now: Now, actor: Staff, location_id: LocationQ = None):
    """Today's visitors in start-time order (rejected and cancelled left out)."""
    return [to_out(v, cfg) for v in service.expected_today(db, now, _scope(actor, location_id))]


@router.get("/visits", response_model=VisitPage, response_model_by_alias=True)
def list_visits(
    db: Db, cfg: Cfg, actor: Staff,
    on: Annotated[date | None, Query(alias="date")] = None,
    status: Annotated[list[str], Query()] = [],  # noqa: B006 - FastAPI copies the default
    q: Annotated[str | None, Query(max_length=100)] = None,
    location_id: LocationQ = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
):
    """Visitor log and search: by date, status, and name / mobile / company / Request ID."""
    rows, total = service.list_visits(db, on=on, statuses=status, q=q, location_ids=_scope(actor, location_id),
                                      page=page, page_size=page_size)
    return VisitPage(items=[to_out(v, cfg) for v in rows], total=total, page=page, page_size=page_size)


@router.get("/visits/{visit_id}", response_model=VisitOut, response_model_by_alias=True)
def get_visit(visit_id: str, db: Db, cfg: Cfg, actor: Staff):
    return to_out(service.get_visit_for(db, actor, visit_id), cfg)


@router.post("/visits/{visit_id}/pass/reprint", response_model=VisitOut, response_model_by_alias=True)
def reprint_pass(visit_id: str, db: Db, cfg: Cfg, now: Now, actor: Staff):
    """The only read that returns the QR token for an existing pass. Each call is audited."""
    return to_out(service.reprint_pass(db, actor, now, visit_id), cfg, include_pass_token=True)


@router.post("/visits", response_model=VisitOut, response_model_by_alias=True, status_code=201)
def register_visitor(body: WalkInIn, background: BackgroundTasks, db: Db, cfg: Cfg, now: Now, actor: Staff):
    """Walk-in: reception registers the visitor. Host approval still applies (doc 11): the host gets the
    approval email and the visitor a receipt."""
    visit = service.register_walk_in(db, cfg, actor, now, body)
    out = to_out(visit, cfg, include_pass_token=True)  # the desk prints or sends a pass issued right away
    dispatch_after_commit(db, cfg, now, mail.queued_ids(db, visit_id=visit.id), background)
    return out


@router.post("/visits/{visit_id}/security-approve", response_model=VisitOut, response_model_by_alias=True)
def security_approve(visit_id: str, body: SecurityApproveIn, db: Db, cfg: Cfg, now: Now, actor: Security):
    """Security approval step, for locations whose policy needs it. Issues the pass."""
    return to_out(service.security_approve(db, actor, now, visit_id, body), cfg, include_pass_token=True)


@router.post("/visits/{visit_id}/security-reject", response_model=VisitOut, response_model_by_alias=True)
def security_reject(visit_id: str, body: SecurityRejectIn, db: Db, cfg: Cfg, now: Now, actor: Security):
    return to_out(service.security_reject(db, actor, now, visit_id, body), cfg)


@router.post("/check-in", response_model=VisitOut, response_model_by_alias=True)
def check_in(body: CheckInIn, db: Db, cfg: Cfg, now: Now, actor: Staff):
    return to_out(service.check_in(db, cfg, actor, now, body), cfg)


@router.post("/check-out", response_model=VisitOut, response_model_by_alias=True)
def check_out(body: GateIn, db: Db, cfg: Cfg, now: Now, actor: Staff):
    return to_out(service.check_out(db, cfg, actor, now, body), cfg)


@router.post("/photo", response_model=PhotoOut, response_model_by_alias=True, status_code=201)
def upload_photo(db: Db, cfg: Cfg, now: Now, actor: Staff, photo: Annotated[UploadFile, File()]):
    """Live photo taken at the desk. Returns the key to send as photoKey when registering."""
    key = save_upload(cfg, photo)
    record(db, actor=actor, action=Action.PHOTO_UPLOADED, entity_type="photo", entity_id=key[:64], at=now,
           source=service.SOURCE)
    db.commit()
    return PhotoOut(photo_key=key)
