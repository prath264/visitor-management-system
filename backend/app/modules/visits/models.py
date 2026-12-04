"""The shared visit record used by the visitor, host and reception portals.

Field names follow the shared format proposed in the audit resolution plan (Batch A) and doc
25.1/25.2: visitor {name, mobile, email, company}, host {id, name, department}, date,
startTime, endTime, passId, rejection {code, remarks}.
"""

from datetime import date, datetime, time
from enum import StrEnum

from sqlalchemy import Date, DateTime, ForeignKey, Index, Integer, String, Text, Time, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.modules.directory.models import Employee
from app.modules.locations.models import Location, LocationPolicy


class VisitStatus(StrEnum):
    """Doc section 15. One value per pair (audit plan D2 recommendation): APPROVED, CHECKED_IN, CHECKED_OUT."""

    PENDING_HOST_APPROVAL = "PENDING_HOST_APPROVAL"
    PENDING_SECURITY_APPROVAL = "PENDING_SECURITY_APPROVAL"
    APPROVED = "APPROVED"
    ON_HOLD = "ON_HOLD"  # stopped at the gate pending review (decision D1); see hold_reason
    CHECKED_IN = "CHECKED_IN"
    CHECKED_OUT = "CHECKED_OUT"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"
    NO_SHOW = "NO_SHOW"


PENDING = (VisitStatus.PENDING_HOST_APPROVAL, VisitStatus.PENDING_SECURITY_APPROVAL)
NOT_GOING_AHEAD = (VisitStatus.REJECTED, VisitStatus.CANCELLED)
HOLD_IDENTITY_REVIEW = "IDENTITY_REVIEW"


class Channel(StrEnum):
    VISITOR_WEB = "VISITOR_WEB"
    RECEPTION = "RECEPTION"


class VisitIdCounter(Base):
    """One counter per year for Request IDs VR-YYYY-NNNNNN (audit plan D1 recommendation)."""

    __tablename__ = "visit_id_counter"

    year: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    last_value: Mapped[int] = mapped_column(Integer, default=0)


class Visit(Base):
    __tablename__ = "visit"
    __table_args__ = (
        Index("ix_visit_date_status", "visit_date", "status"),
        Index("ix_visit_status", "status"),
        Index("ix_visit_visitor_mobile", "visitor_mobile"),
    )

    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    status: Mapped[str] = mapped_column(String(32))
    visit_type: Mapped[str] = mapped_column(String(32), default="NORMAL")
    channel: Mapped[str] = mapped_column(String(32))

    location_id: Mapped[str] = mapped_column(ForeignKey("location.id"))
    # The location policy version this visit was checked against when it was registered (decision D2).
    policy_version_id: Mapped[int] = mapped_column(ForeignKey("location_policy.id"))
    building: Mapped[str | None] = mapped_column(String(120))
    gate: Mapped[str | None] = mapped_column(String(120))

    # Visitor details as entered for this visit (kept per visit so history never changes).
    visitor_name: Mapped[str] = mapped_column(String(120))
    visitor_mobile: Mapped[str] = mapped_column(String(20))
    visitor_email: Mapped[str | None] = mapped_column(String(320))
    visitor_company: Mapped[str | None] = mapped_column(String(200))
    photo_key: Mapped[str | None] = mapped_column(String(300))

    host_id: Mapped[str] = mapped_column(ForeignKey("employee.id"))
    purpose: Mapped[str] = mapped_column(String(300))
    visit_date: Mapped[date] = mapped_column(Date)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    remarks: Mapped[str | None] = mapped_column(Text)

    # Pass: a random id; the QR token is derived from it and signed. Clearing pass_id revokes the pass.
    pass_id: Mapped[str | None] = mapped_column(String(40), unique=True)
    pass_issued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    rejection_code: Mapped[str | None] = mapped_column(String(16))
    rejection_remarks: Mapped[str | None] = mapped_column(Text)

    hold_reason: Mapped[str | None] = mapped_column(String(32))
    held_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    held_by: Mapped[str | None] = mapped_column(String(64))

    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checked_in_by: Mapped[str | None] = mapped_column(String(64))
    checked_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    checked_out_by: Mapped[str | None] = mapped_column(String(64))

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_by: Mapped[str] = mapped_column(String(64))
    status_changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    location: Mapped[Location] = relationship(lazy="joined")
    policy_version: Mapped[LocationPolicy] = relationship()
    host: Mapped[Employee] = relationship(lazy="joined")
