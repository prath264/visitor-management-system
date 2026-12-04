from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.passes.tokens import make_token
from app.modules.visits.models import Visit
from app.modules.visits.schemas import HostOut, RejectionOut, VisitorOut, VisitOut


def next_request_id(db: Session, now: datetime) -> str:
    """VR-YYYY-NNNNNN. Atomic per-year counter, safe under concurrent registrations."""
    value = db.execute(
        text(
            "INSERT INTO visit_id_counter (year, last_value) VALUES (:y, 1) "
            "ON CONFLICT (year) DO UPDATE SET last_value = visit_id_counter.last_value + 1 "
            "RETURNING last_value"
        ),
        {"y": now.year},
    ).scalar_one()
    return f"VR-{now.year}-{value:06d}"


def to_out(v: Visit, settings: Settings, *, include_pass_token: bool = False) -> VisitOut:
    """The QR token admits the visitor, so it is left out unless the caller has just issued the pass or
    is an explicit, audited reprint (Lord finding #3). Lists and lookups never carry it."""
    token = None
    if include_pass_token and v.pass_id:
        token = make_token(settings.pass_signing_secret.get_secret_value(), v.id, v.pass_id)
    return VisitOut(
        id=v.id, status=v.status, visit_type=v.visit_type, channel=v.channel,
        location_id=v.location_id, location=v.location.name, building=v.building, gate=v.gate,
        visitor=VisitorOut(name=v.visitor_name, mobile=v.visitor_mobile, email=v.visitor_email,
                           company=v.visitor_company),
        host=HostOut(id=v.host.id, name=v.host.name, department=v.host.department),
        purpose=v.purpose, date=v.visit_date, start_time=v.start_time, end_time=v.end_time,
        remarks=v.remarks, has_photo=bool(v.photo_key), pass_id=v.pass_id, pass_token=token,
        rejection=RejectionOut(code=v.rejection_code, remarks=v.rejection_remarks) if v.rejection_code else None,
        hold_reason=v.hold_reason,
        created_at=v.created_at, created_by=v.created_by, status_changed_at=v.status_changed_at,
        checked_in_at=v.checked_in_at, checked_out_at=v.checked_out_at,
    )
