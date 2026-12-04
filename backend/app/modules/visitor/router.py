"""Visitor portal API (website / PWA). Sign-in is a mobile OTP; every other call needs the X-Visitor-Token header
and only ever sees the visits booked with that mobile number."""

from datetime import date, datetime, time
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, UploadFile
from pydantic import field_validator
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.modules.audit.service import Action, record
from app.modules.notifications import service as mail
from app.modules.notifications.dispatch import dispatch_after_commit
from app.modules.reception.schemas import PhotoOut
from app.modules.storage.photos import save_upload
from app.modules.visitor import otp, service
from app.modules.visitor import tokens as visitor_tokens
from app.modules.visitor.tokens import visitor_actor, visitor_mobile
from app.modules.visits.models import Visit, VisitStatus
from app.modules.visits.schemas import Camel, VisitIn, VisitOut, normalize_mobile
from app.modules.visits.service import to_out

router = APIRouter(tags=["visitor"])

Db = Annotated[Session, Depends(get_db)]
Cfg = Annotated[Settings, Depends(get_settings)]
Now = Annotated[datetime, Depends(get_now)]
Mobile = Annotated[str, Depends(visitor_mobile)]


class MobileIn(Camel):
    mobile: str

    @field_validator("mobile")
    @classmethod
    def _mobile(cls, v: str) -> str:
        return normalize_mobile(v)


class OtpSentOut(Camel):
    expires_in_seconds: int
    resend_after_seconds: int
    resends_left: int


class VerifyIn(MobileIn):
    otp: str

    @field_validator("otp")
    @classmethod
    def _otp(cls, v: str) -> str:
        v = v.strip()
        if not (len(v) == 6 and v.isdigit()):
            raise ValueError("Enter the 6-digit OTP.")
        return v


class TokenOut(Camel):
    token: str
    expires_in_seconds: int


class VisitList(Camel):
    items: list[VisitOut]


class ReasonIn(Camel):
    reason: str | None = None


class RescheduleIn(ReasonIn):
    date: date
    start_time: time
    end_time: time


def _out(v: Visit, cfg: Settings) -> VisitOut:
    """The visitor's own pass QR is shown only while the visit is approved."""
    return to_out(v, cfg, include_pass_token=v.status == VisitStatus.APPROVED)


def _send_mail(db: Session, cfg: Settings, now: datetime, visit: Visit, background: BackgroundTasks) -> None:
    dispatch_after_commit(db, cfg, now, mail.queued_ids(db, visit_id=visit.id), background)


# ---------------------------------------------------------------- sign-in


@router.post("/api/visitor/otp/send", response_model=OtpSentOut, response_model_by_alias=True)
def send_otp(body: MobileIn, db: Db, cfg: Cfg, now: Now):
    return OtpSentOut(**otp.send(db, cfg, now, body.mobile))


@router.post("/api/visitor/otp/verify", response_model=TokenOut, response_model_by_alias=True)
def verify_otp(body: VerifyIn, db: Db, cfg: Cfg, now: Now):
    otp.verify(db, cfg, now, body.mobile, body.otp)
    token, seconds = visitor_tokens.issue(cfg, body.mobile)
    return TokenOut(token=token, expires_in_seconds=seconds)


# ---------------------------------------------------------------- request


@router.post("/api/visitor/photo", response_model=PhotoOut, response_model_by_alias=True)
def upload_photo(db: Db, cfg: Cfg, now: Now, mobile: Mobile, photo: Annotated[UploadFile, File()]):
    """Live photo for the request. Returns the key to send as photoKey."""
    key = save_upload(cfg, photo)
    record(db, actor=visitor_actor(mobile), action=Action.PHOTO_UPLOADED, entity_type="photo", entity_id=key[:64],
           at=now, source=service.SOURCE)
    db.commit()
    return PhotoOut(photo_key=key)


@router.post("/api/visits", response_model=VisitOut, response_model_by_alias=True, status_code=201)
def submit_visit(body: VisitIn, background: BackgroundTasks, db: Db, cfg: Cfg, now: Now, mobile: Mobile):
    """New request from the visitor. The host gets the approval email (log mode in dev: written to the server log,
    never sent) and the visitor a receipt."""
    visit = service.submit(db, cfg, now, mobile, body)
    out = _out(visit, cfg)
    _send_mail(db, cfg, now, visit, background)
    return out


# ---------------------------------------------------------------- my visits


@router.get("/api/visitor/visits", response_model=VisitList, response_model_by_alias=True)
def list_my_visits(db: Db, cfg: Cfg, mobile: Mobile):
    return VisitList(items=[_out(v, cfg) for v in service.my_visits(db, mobile)])


@router.get("/api/visitor/visits/{visit_id}", response_model=VisitOut, response_model_by_alias=True)
def get_my_visit(visit_id: str, db: Db, cfg: Cfg, mobile: Mobile):
    return _out(service.my_visit(db, mobile, visit_id), cfg)


@router.post("/api/visitor/visits/{visit_id}/cancel", response_model=VisitOut, response_model_by_alias=True)
def cancel_visit(visit_id: str, body: ReasonIn, db: Db, cfg: Cfg, now: Now, mobile: Mobile):
    return _out(service.cancel(db, now, mobile, visit_id, body.reason), cfg)


@router.post("/api/visitor/visits/{visit_id}/reschedule", response_model=VisitOut, response_model_by_alias=True)
def reschedule_visit(visit_id: str, body: RescheduleIn, background: BackgroundTasks, db: Db, cfg: Cfg, now: Now,
                     mobile: Mobile):
    visit = service.reschedule(db, cfg, now, mobile, visit_id, new_date=body.date, start=body.start_time,
                               end=body.end_time, reason=body.reason)
    out = _out(visit, cfg)
    _send_mail(db, cfg, now, visit, background)
    return out
