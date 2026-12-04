import re
from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, field_serializer, field_validator, model_validator
from pydantic.alias_generators import to_camel

NAME_RE = re.compile(r"^[A-Za-z][A-Za-z .'-]{1,79}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
MOBILE_RE = re.compile(r"^[6-9]\d{9}$")
REQUEST_ID_RE = re.compile(r"^VR-\d{4}-\d{6}$")


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


def hhmm(t: time | None) -> str | None:
    return t.strftime("%H:%M") if t else None


class VisitorOut(Camel):
    name: str
    mobile: str
    email: str | None
    company: str | None


class HostOut(Camel):
    id: str
    name: str
    department: str


class RejectionOut(Camel):
    code: str
    remarks: str | None


class VisitOut(Camel):
    id: str
    status: str
    visit_type: str
    channel: str
    location_id: str
    location: str
    building: str | None
    gate: str | None
    visitor: VisitorOut
    host: HostOut
    purpose: str
    date: date
    start_time: time
    end_time: time
    remarks: str | None
    has_photo: bool
    pass_id: str | None
    pass_token: str | None
    rejection: RejectionOut | None
    hold_reason: str | None = None
    created_at: datetime
    created_by: str
    status_changed_at: datetime
    checked_in_at: datetime | None
    checked_out_at: datetime | None

    @field_serializer("start_time", "end_time")
    def _ser_time(self, t: time) -> str | None:
        return hhmm(t)


class VisitPage(Camel):
    items: list[VisitOut]
    total: int
    page: int
    page_size: int


class VisitIn(Camel):
    """A new visit request (fields from doc 25.2 / 25.9). The visitor portal sends this; the mobile comes from
    the visitor's OTP token, never from the body."""

    visit_type: str = "NORMAL"
    location_id: str
    building: str | None = None
    gate: str | None = None
    full_name: str
    email: str | None = None
    company: str | None = None
    host_id: str
    purpose: str
    purpose_other: str | None = None
    date: date
    start_time: time
    end_time: time
    remarks: str | None = None
    photo_key: str | None = None

    @model_validator(mode="before")
    @classmethod
    def _strip_strings(cls, data):
        if isinstance(data, dict):
            return {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items()}
        return data

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        if not NAME_RE.match(v):
            raise ValueError("Enter the visitor's full name as on their ID (letters only).")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        if v and not EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address.")
        return v or None

    @field_validator("purpose")
    @classmethod
    def _purpose(cls, v: str) -> str:
        if not v or len(v) > 200:
            raise ValueError("Select the purpose of the visit.")
        return v

    @field_validator("remarks")
    @classmethod
    def _remarks(cls, v: str | None) -> str | None:
        if v and len(v) > 1000:
            raise ValueError("Remarks can be at most 1000 characters.")
        return v or None


def normalize_mobile(v: str) -> str:
    v = v.strip().removeprefix("+91").replace(" ", "")
    if not MOBILE_RE.match(v):
        raise ValueError("Enter a 10-digit Indian mobile number.")
    return v


class WalkInIn(VisitIn):
    """Reception registers a visitor at the desk (UC-07 walk-in): the same fields plus the visitor's mobile."""

    mobile: str

    @field_validator("mobile")
    @classmethod
    def _mobile(cls, v: str) -> str:
        return normalize_mobile(v)
