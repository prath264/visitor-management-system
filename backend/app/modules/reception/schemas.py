from datetime import date, datetime
from typing import Literal

from pydantic import Field, field_validator, model_validator

from app.modules.visits.constants import APPROVAL_STAGE_CODES
from app.modules.visits.schemas import Camel


class Stats(Camel):
    expected_today: int
    currently_inside: int
    pending_approvals: int
    completed_today: int
    total_this_month: int


class TrendPoint(Camel):
    date: str          # "24 Nov", as the chart shows it
    iso_date: date
    visitors: int


class ActivityItem(Camel):
    id: str            # audit event id
    visit_id: str
    name: str
    purpose: str
    time: str          # "11:24 AM" in site time
    at: datetime
    status: Literal["checked_in", "checked_out", "pending"]


class Summary(Camel):
    """GET /api/reception/summary: the three data sets of frontend/src/mock/reception.js."""

    stats: Stats
    visitor_trend: list[TrendPoint]
    recent_activity: list[ActivityItem]


class SecurityApproveIn(Camel):
    remarks: str | None = Field(default=None, max_length=1000)

    @field_validator("remarks", mode="before")
    @classmethod
    def _strip(cls, v):
        return (v.strip() or None) if isinstance(v, str) else v


class SecurityRejectIn(Camel):
    """A security officer rejects at the security step. Remarks are always required (Lord finding #9),
    because the visitor and host are told why."""

    code: str
    remarks: str = Field(min_length=3, max_length=1000)

    @field_validator("remarks", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v

    @model_validator(mode="after")
    def _check(self):
        if self.code not in APPROVAL_STAGE_CODES:
            raise ValueError("Select a valid rejection reason.")
        return self


class GateIn(Camel):
    """Identify the visit by scanned QR token or typed Request ID (doc 25.10)."""

    pass_token: str | None = Field(default=None, max_length=200)
    request_id: str | None = Field(default=None, max_length=20)
    remarks: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _one(self):
        self.pass_token = (self.pass_token or "").strip() or None
        self.request_id = (self.request_id or "").strip().upper() or None
        if bool(self.pass_token) == bool(self.request_id):
            raise ValueError("Scan the pass QR or enter the Request ID (one of them).")
        return self


class CheckInIn(GateIn):
    """Check-in also records the gate identity check (Prath decision D1).
    PASS admits, FAIL refuses (REJ-03), MANUAL_REVIEW puts the visit ON_HOLD with no check-in."""

    identity_check: Literal["PASS", "FAIL", "MANUAL_REVIEW"]


class PhotoOut(Camel):
    photo_key: str
