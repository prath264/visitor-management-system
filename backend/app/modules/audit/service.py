from datetime import datetime

from sqlalchemy.orm import Session

from app.core.security import Principal
from app.modules.audit.models import AuditEvent


class Action:
    VISIT_REGISTERED = "VISIT_REGISTERED"
    VISIT_APPROVED = "VISIT_APPROVED"
    VISIT_REJECTED = "VISIT_REJECTED"
    PASS_ISSUED = "PASS_ISSUED"  # noqa: S105 - an action name, not a secret
    CHECKED_IN = "CHECKED_IN"
    CHECKED_OUT = "CHECKED_OUT"
    CHECK_IN_DENIED = "CHECK_IN_DENIED"
    CHECK_OUT_DENIED = "CHECK_OUT_DENIED"
    VISIT_HELD = "VISIT_HELD"
    PASS_REPRINTED = "PASS_REPRINTED"  # noqa: S105 - an action name, not a secret
    PHOTO_UPLOADED = "PHOTO_UPLOADED"
    POLICY_CHANGED = "POLICY_CHANGED"
    STAFF_SIGNED_IN = "STAFF_SIGNED_IN"
    DIRECTORY_SYNCED = "DIRECTORY_SYNCED"
    VISIT_CANCELLED = "VISIT_CANCELLED"
    VISIT_RESCHEDULED = "VISIT_RESCHEDULED"
    OTP_VERIFIED = "OTP_VERIFIED"
    OTP_LOCKED = "OTP_LOCKED"


def record(db: Session, *, actor: Principal, action: str, entity_type: str, entity_id: str, at: datetime,
           source: str, location_id: str | None = None, old_status: str | None = None,
           new_status: str | None = None, reason_code: str | None = None, remarks: str | None = None,
           data: dict | None = None) -> AuditEvent:
    ev = AuditEvent(at=at, actor_id=actor.user_id, actor_name=actor.name, actor_role=actor.primary_role,
                    action=action, entity_type=entity_type, entity_id=entity_id, location_id=location_id,
                    old_status=old_status, new_status=new_status, reason_code=reason_code, remarks=remarks,
                    source=source, data=data)
    db.add(ev)
    return ev
