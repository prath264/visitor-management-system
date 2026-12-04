"""Transactional outbox for VAMS email.

Callers enqueue mail in the same transaction as the change that causes it, then call dispatch() after the
commit. dispatch() renders each message and, depending on VAMS_MAIL_MODE, drops it (off), writes it to the
server log (log) or sends it through Microsoft Graph (send). Every outcome is written to the audit log.
"""

import logging
from collections.abc import Callable
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import Principal
from app.modules.audit.service import record
from app.modules.notifications import templates
from app.modules.notifications.models import MailOutbox, MailStatus
from app.modules.visits.models import Visit, VisitStatus

log = logging.getLogger("vams.mail")

SYSTEM = Principal(user_id="system", name="VAMS")


class Kind:
    HOST_APPROVAL_REQUEST = "HOST_APPROVAL_REQUEST"
    HOST_DECISION_CONFIRMATION = "HOST_DECISION_CONFIRMATION"
    VISITOR_REQUEST_SUBMITTED = "VISITOR_REQUEST_SUBMITTED"


class Action:
    MAIL_SENT = "MAIL_SENT"
    MAIL_LOGGED = "MAIL_LOGGED"
    MAIL_SKIPPED = "MAIL_SKIPPED"
    MAIL_FAILED = "MAIL_FAILED"


def enqueue(db: Session, *, kind: str, visit: Visit, to: str | None, now: datetime,
            context: str | None = None) -> MailOutbox:
    row = MailOutbox(created_at=now, kind=kind, visit_id=visit.id, to_address=to, context=context,
                     status=MailStatus.QUEUED, attempts=0)
    db.add(row)
    db.flush()
    return row


def on_visit_registered(db: Session, visit: Visit, now: datetime) -> list[int]:
    """New request: the host is asked to decide (if host approval applies) and the visitor gets a receipt."""
    ids = []
    if visit.status == VisitStatus.PENDING_HOST_APPROVAL:
        ids.append(enqueue(db, kind=Kind.HOST_APPROVAL_REQUEST, visit=visit, to=visit.host.email, now=now).id)
        if visit.visitor_email:
            ids.append(enqueue(db, kind=Kind.VISITOR_REQUEST_SUBMITTED, visit=visit, to=visit.visitor_email,
                               now=now).id)
    return ids


def skip_queued_host_requests(db: Session, visit_id: str) -> None:
    """Host approval mail for the visit that has not gone out yet (queued, or failed and waiting for a retry)."""
    db.execute(update(MailOutbox)
               .where(MailOutbox.visit_id == visit_id, MailOutbox.kind == Kind.HOST_APPROVAL_REQUEST,
                      MailOutbox.status.in_([MailStatus.QUEUED, MailStatus.FAILED]))
               .values(status=MailStatus.SKIPPED, last_error="replaced by a newer request"))


# A Sender delivers one message: (to, subject, html) -> None, raising on failure.
Sender = Callable[..., None]


def _render(db: Session, settings: Settings, row: MailOutbox, visit: Visit, now: datetime):
    from app.modules.visits.host_links import issue_link_token

    if row.kind == Kind.HOST_APPROVAL_REQUEST:
        token, expires = issue_link_token(db, settings, visit, now)
        base = settings.frontend_base_url.rstrip("/") + "/host/decision?token=" + token
        when = expires.strftime("on %d %b %Y at %H:%M")
        return templates.host_approval_request(visit, base + "&action=approve", base + "&action=reject", when)
    if row.kind == Kind.HOST_DECISION_CONFIRMATION:
        return templates.host_decision_confirmation(visit, row.context or "")
    if row.kind == Kind.VISITOR_REQUEST_SUBMITTED:
        return templates.visitor_request_submitted(visit)
    raise ValueError(f"Unknown mail kind {row.kind}")


def _mask(addr: str | None) -> str | None:
    if not addr or "@" not in addr:
        return addr
    user, domain = addr.split("@", 1)
    return user[:2] + "***@" + domain


def dispatch(db: Session, settings: Settings, now: datetime, ids: list[int], sender: Sender | None = None) -> None:
    """Process queued outbox rows. Commits per message so one failure never loses the others."""
    mode = settings.effective_mail_mode
    for mail_id in ids:
        row = db.scalar(select(MailOutbox).where(MailOutbox.id == mail_id, MailOutbox.status == MailStatus.QUEUED)
                        .with_for_update(skip_locked=True))
        if row is None:
            continue
        visit = db.get(Visit, row.visit_id) if row.visit_id else None
        row.attempts += 1
        row.mode = mode
        row.processed_at = now
        error = None
        if mode == "off":
            row.status, error = MailStatus.SKIPPED, "mail mode is off"
        elif not row.to_address:
            row.status, error = MailStatus.SKIPPED, "no email address"
        elif visit is None:
            row.status, error = MailStatus.SKIPPED, "visit not found"
        elif row.kind == Kind.HOST_APPROVAL_REQUEST and visit.status != VisitStatus.PENDING_HOST_APPROVAL:
            # Cancelled, rescheduled or decided before this mail went out: never mint fresh links for it.
            row.status, error = MailStatus.SKIPPED, "visit no longer waiting for host approval"
        else:
            msg = _render(db, settings, row, visit, now)
            row.subject = msg.subject[:300]
            if mode == "log":
                row.status = MailStatus.LOGGED
                if settings.app_env in ("dev", "test"):
                    # Dev only: the full text, so a developer can open the Approve / Reject links.
                    log.info("MAIL (log mode, not sent) to=%s subject=%s\n%s", row.to_address, msg.subject, msg.text)
                else:
                    log.info("MAIL (log mode, not sent) to=%s subject=%s", _mask(row.to_address), msg.subject)
            else:
                try:
                    (sender or _graph_sender(settings))(to=row.to_address, subject=msg.subject, html=msg.html)
                    row.status = MailStatus.SENT
                except Exception as exc:  # noqa: BLE001 - recorded on the row and in the audit log
                    row.status, error = MailStatus.FAILED, getattr(exc, "code", type(exc).__name__)
                    log.warning("MAIL failed id=%s kind=%s error=%s", row.id, row.kind, error)
        row.last_error = error
        action = {MailStatus.SENT: Action.MAIL_SENT, MailStatus.LOGGED: Action.MAIL_LOGGED,
                  MailStatus.SKIPPED: Action.MAIL_SKIPPED}.get(row.status, Action.MAIL_FAILED)
        record(db, actor=SYSTEM, action=action, entity_type="visit", entity_id=row.visit_id or "-", at=now,
               source="MAIL", location_id=visit.location_id if visit else None, remarks=error,
               data={"mailId": row.id, "kind": row.kind, "mode": mode, "to": _mask(row.to_address)})
        db.commit()


def _graph_sender(settings: Settings) -> Sender:
    from app.modules.notifications.graph_mail import GraphMailer

    return GraphMailer(settings).send


def queued_ids(db: Session, limit: int = 100, visit_id: str | None = None) -> list[int]:
    q = select(MailOutbox.id).where(MailOutbox.status == MailStatus.QUEUED)
    if visit_id:
        q = q.where(MailOutbox.visit_id == visit_id)
    return list(db.scalars(q.order_by(MailOutbox.id).limit(limit)).all())
