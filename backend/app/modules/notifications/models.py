from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class MailStatus:
    QUEUED = "QUEUED"
    SENT = "SENT"        # accepted by Microsoft Graph
    LOGGED = "LOGGED"    # mail mode "log": written to the server log, not sent
    SKIPPED = "SKIPPED"  # mail mode "off", or no address to send to
    FAILED = "FAILED"    # Graph refused or was unreachable; can be retried


class MailOutbox(Base):
    """One row per email VAMS means to send, written in the same transaction as the change that causes it.

    The body is rendered when the mail is dispatched and is never stored, so the database never holds a
    working Approve / Reject link.
    """

    __tablename__ = "mail_outbox"
    __table_args__ = (Index("ix_mail_outbox_status", "status"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    kind: Mapped[str] = mapped_column(String(40))
    visit_id: Mapped[str | None] = mapped_column(ForeignKey("visit.id"))
    to_address: Mapped[str | None] = mapped_column(String(320))
    # Small, non-secret context for the template (e.g. the decision for a confirmation).
    context: Mapped[str | None] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(16), default=MailStatus.QUEUED)
    mode: Mapped[str | None] = mapped_column(String(8))
    subject: Mapped[str | None] = mapped_column(String(300))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(Text)
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HostActionToken(Base):
    """An Approve / Reject link sent to a host. Only the SHA-256 of the token is stored; it is single-use,
    expires, and is tied to one visit and one host."""

    __tablename__ = "host_action_token"
    __table_args__ = (Index("ix_host_action_token_visit", "visit_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    visit_id: Mapped[str] = mapped_column(ForeignKey("visit.id"))
    host_id: Mapped[str] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    used_decision: Mapped[str | None] = mapped_column(String(16))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
