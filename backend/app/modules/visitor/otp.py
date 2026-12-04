"""Mobile OTP for visitors.

There is no SMS gateway yet (DLT registration is done; the provider is parked). Until one is wired:
- dev/test: the code is VAMS_OTP_DEV_CODE if set (e.g. 123456), else random; either way it is written to the
  server log so a developer can sign in.
- staging/prod: sending is refused with 503 OTP_SMS_NOT_CONFIGURED (fail closed, never a fixed code).
"""

import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError
from app.modules.audit.service import Action, record
from app.modules.visitor.models import VisitorOtp
from app.modules.visitor.tokens import visitor_actor

log = logging.getLogger("vams.otp")


def _hash(settings: Settings, mobile: str, code: str) -> str:
    key = settings.visitor_token_secret.get_secret_value().encode()
    return hmac.new(key, f"{mobile}:{code}".encode(), hashlib.sha256).hexdigest()


def _masked(mobile: str) -> str:
    return mobile[:2] + "XXXXXX" + mobile[-2:]


def _seconds(delta: timedelta) -> int:
    return max(1, int(delta.total_seconds() + 0.999))


def send(db: Session, settings: Settings, now: datetime, mobile: str) -> dict:
    if settings.app_env not in ("dev", "test"):
        raise ApiError(503, "OTP_SMS_NOT_CONFIGURED", "OTP by SMS is not available yet. Please contact reception.")
    # Create the row first if needed, so two sends at once for a new mobile both lock the same row instead of
    # both inserting it (the second insert would fail with a 500).
    db.execute(pg_insert(VisitorOtp).values(mobile=mobile, window_started_at=now, sent_at=now, expires_at=now,
                                            sends=0, wrong_attempts=0)
               .on_conflict_do_nothing(index_elements=[VisitorOtp.mobile]))
    row = db.scalar(select(VisitorOtp).where(VisitorOtp.mobile == mobile).with_for_update())
    max_sends = 1 + settings.otp_max_resends
    if row.sends == 0 or now - row.window_started_at >= timedelta(minutes=settings.otp_window_minutes):
        row.window_started_at, row.sends = now, 0  # first send for this mobile, or a new window
    else:
        wait = row.sent_at + timedelta(seconds=settings.otp_resend_after_seconds) - now
        if row.sends >= max_sends:
            end = row.window_started_at + timedelta(minutes=settings.otp_window_minutes)
            raise ApiError(429, "OTP_RESEND_LIMIT", "You have reached the resend limit. Please try again later.",
                           {"retryAfterSeconds": _seconds(end - now)})
        if wait.total_seconds() > 0:
            raise ApiError(429, "OTP_RESEND_TOO_SOON", "Please wait before asking for a new OTP.",
                           {"retryAfterSeconds": _seconds(wait)})
    code = settings.otp_dev_code or f"{secrets.randbelow(10**6):06d}"
    row.code_hash = _hash(settings, mobile, code)
    row.sent_at = now
    row.expires_at = now + timedelta(seconds=settings.otp_expiry_seconds)
    row.sends += 1
    row.wrong_attempts = 0
    db.commit()
    log.info("OTP (dev only, no SMS) for %s is %s", _masked(mobile), code)
    return {"expires_in_seconds": settings.otp_expiry_seconds,
            "resend_after_seconds": settings.otp_resend_after_seconds,
            "resends_left": max(0, max_sends - row.sends)}


def verify(db: Session, settings: Settings, now: datetime, mobile: str, code: str) -> None:
    """Returns when the code is right; raises otherwise. A code works once."""
    row = db.scalar(select(VisitorOtp).where(VisitorOtp.mobile == mobile).with_for_update())
    if row is None or row.code_hash is None:
        raise ApiError(400, "OTP_NOT_SENT", "Please request an OTP first.")
    if row.wrong_attempts >= settings.otp_max_wrong_attempts:
        raise ApiError(429, "OTP_LOCKED", "Too many wrong attempts. Please request a new OTP.")
    if now > row.expires_at:
        raise ApiError(410, "OTP_EXPIRED", "This OTP has expired. Please request a new one.")
    if not hmac.compare_digest(row.code_hash, _hash(settings, mobile, code)):
        row.wrong_attempts += 1
        left = settings.otp_max_wrong_attempts - row.wrong_attempts
        if left <= 0:
            record(db, actor=visitor_actor(mobile), action=Action.OTP_LOCKED, entity_type="visitor",
                   entity_id=_masked(mobile), at=now, source="VISITOR_WEB")
        db.commit()
        if left <= 0:
            raise ApiError(429, "OTP_LOCKED", "Too many wrong attempts. Please request a new OTP.")
        raise ApiError(400, "OTP_INVALID", f"That OTP is not correct. {left} attempt{'s' if left != 1 else ''} left.",
                       {"attemptsLeft": left})
    row.code_hash = None
    row.verified_at = now
    record(db, actor=visitor_actor(mobile), action=Action.OTP_VERIFIED, entity_type="visitor",
           entity_id=_masked(mobile), at=now, source="VISITOR_WEB")
    db.commit()
