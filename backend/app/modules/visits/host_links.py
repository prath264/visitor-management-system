"""Approve / Reject links in the host's email.

The token is 32 random bytes (url-safe), sent only in the email. The database keeps its SHA-256, so a
database reader cannot use a link. A token is tied to one visit and one host, is single-use, expires after
VAMS_HOST_ACTION_LINK_HOURS or at the end of the visit date (whichever is first), and a newer email for the
same visit replaces it.
"""

import hashlib
import secrets
from datetime import datetime, time, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError
from app.modules.notifications.models import HostActionToken
from app.modules.visits.models import Visit


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def revoke_links(db: Session, visit_id: str, now: datetime) -> None:
    """Every unused link for the visit stops working (newer email, cancel or reschedule)."""
    db.execute(update(HostActionToken)
               .where(HostActionToken.visit_id == visit_id, HostActionToken.used_at.is_(None),
                      HostActionToken.revoked_at.is_(None))
               .values(revoked_at=now))


def issue_link_token(db: Session, settings: Settings, visit: Visit, now: datetime) -> tuple[str, datetime]:
    revoke_links(db, visit.id, now)
    token = secrets.token_urlsafe(32)
    end_of_visit_day = datetime.combine(visit.visit_date, time(23, 59, 59), now.tzinfo)
    expires = min(now + timedelta(hours=settings.host_action_link_hours), end_of_visit_day)
    db.add(HostActionToken(token_hash=hash_token(token), visit_id=visit.id, host_id=visit.host_id,
                           created_at=now, expires_at=expires))
    db.flush()
    return token, expires


def invalid() -> ApiError:
    return ApiError(400, "INVALID_TOKEN", "This link is not valid. Please use the latest email from VAMS.")


def find_token(db: Session, token: str, now: datetime, *, lock: bool) -> HostActionToken:
    """The live token row, or an error. The visit's own state is checked by the caller."""
    if not token or len(token) > 100:
        raise invalid()
    q = select(HostActionToken).where(HostActionToken.token_hash == hash_token(token))
    if lock:
        q = q.with_for_update()
    row = db.scalar(q)
    if row is None:
        raise invalid()
    if row.used_at is not None:
        raise ApiError(409, "ALREADY_DECIDED", "A decision has already been recorded with this link.",
                       {"decision": row.used_decision})
    if row.revoked_at is not None:
        raise ApiError(410, "TOKEN_EXPIRED", "This link was replaced by a newer email. Please use the latest one.")
    if now > row.expires_at:
        raise ApiError(410, "TOKEN_EXPIRED", "This link has expired.")
    return row
