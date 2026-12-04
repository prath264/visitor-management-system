"""Reading and changing the versioned location policy."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import Principal
from app.modules.audit.service import Action, record
from app.modules.locations.models import Location, LocationPolicy


def current_policy(db: Session, location_id: str) -> LocationPolicy | None:
    return db.scalar(select(LocationPolicy).where(LocationPolicy.location_id == location_id,
                                                  LocationPolicy.effective_to.is_(None)))


def set_policy(db: Session, actor: Principal, now: datetime, location_id: str, rules: dict,
               reason: str, *, source: str) -> LocationPolicy:
    """Close the current version and add the next one. Audited. The caller commits."""
    # Lock the location so two changes at once cannot both take the same version number.
    loc = db.scalar(select(Location).where(Location.id == location_id).with_for_update())
    if loc is None:
        raise LookupError(location_id)
    old = current_policy(db, location_id)
    if old is not None:
        old.effective_to = now
        db.flush()
    new = LocationPolicy(location_id=location_id, version=(old.version + 1) if old else 1, rules=rules,
                         effective_from=now, created_by=actor.user_id, change_reason=reason)
    db.add(new)
    db.flush()
    record(db, actor=actor, action=Action.POLICY_CHANGED, entity_type="location_policy", entity_id=str(new.id),
           at=now, source=source, location_id=location_id, remarks=reason,
           data={"version": new.version, "previousVersionId": old.id if old else None})
    return new
