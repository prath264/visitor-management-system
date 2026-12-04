"""Location policy: which fields show / are required, and the schedule rules.

Mirrors frontend/src/mock/visitor.js (BASE_POLICY) and frontend/src/lib/schedule.js so the
backend re-checks exactly what the form checks (master doc section 20).
"""

from datetime import date, datetime, time, timedelta

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class _Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class FieldRule(_Camel):
    show: bool = False
    required: bool = False
    options: list[str] = []
    types: list[str] = []


class PolicyFields(_Camel):
    building: FieldRule = FieldRule(show=True)
    gate: FieldRule = FieldRule()
    photo: FieldRule = FieldRule(show=True, required=True)
    id_proof: FieldRule = FieldRule()
    email: FieldRule = FieldRule(show=True, required=True)
    company: FieldRule = FieldRule(show=True, required=True)
    visitor_ref_id: FieldRule = FieldRule()


class Booking(_Camel):
    max_days_ahead: int = 30
    same_day_allowed: bool = True
    min_lead_minutes: int = 60


class Hours(_Camel):
    start: str = "09:00"
    end: str = "18:00"


class LocationPolicy(_Camel):
    visit_types: list[str] = ["NORMAL"]
    fields: PolicyFields = PolicyFields()
    booking: Booking = Booking()
    hours: Hours = Hours()
    max_duration_hours: int = 8
    walk_in_allowed: bool = True
    host_approval_required: bool = True
    security_approval_required: bool = False
    declaration_text: str | None = None


def parse_policy(raw: dict | None) -> LocationPolicy:
    return LocationPolicy.model_validate(raw or {})


def _t(s: str) -> time:
    h, m = s.split(":")
    return time(int(h), int(m))


def _minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def validate_schedule(d: date | None, start: time | None, end: time | None, policy: LocationPolicy,
                      now: datetime, *, walk_in: bool = False) -> dict[str, str]:
    """Same rules and messages as validateSchedule() in frontend/src/lib/schedule.js.

    walk_in=True (reception registering someone at the desk) skips the same-day notice rule
    and the same-day-allowed switch, because the visitor is already here (doc 11: walk-in
    still applies the other checks and approvals).
    """
    e: dict[str, str] = {}
    today = now.date()
    same_day_ok = policy.booking.same_day_allowed or walk_in
    min_date = today if same_day_ok else today + timedelta(days=1)
    max_date = today + timedelta(days=policy.booking.max_days_ahead)
    if d is None:
        e["date"] = "Select the visit date."
    elif d < min_date:
        e["date"] = ("The date cannot be in the past." if same_day_ok
                     else "Same-day visits are not allowed at this location. Pick a later date.")
    elif d > max_date:
        e["date"] = f"You can book up to {policy.booking.max_days_ahead} days ahead."

    open_m, close_m = _minutes(_t(policy.hours.start)), _minutes(_t(policy.hours.end))
    if start is None:
        e["startTime"] = "Select a start time."
    elif _minutes(start) < open_m or _minutes(start) >= close_m:
        e["startTime"] = f"Visits are allowed between {policy.hours.start} and {policy.hours.end}."
    elif d == today and not walk_in:
        if _minutes(start) < now.hour * 60 + now.minute + policy.booking.min_lead_minutes:
            e["startTime"] = f"Same-day visits need at least {policy.booking.min_lead_minutes} minutes' notice."

    if end is None:
        e["endTime"] = "Select an end time."
    elif start is not None and _minutes(end) <= _minutes(start):
        e["endTime"] = "End time must be after the start time."
    elif _minutes(end) > close_m:
        e["endTime"] = f"Visits must end by {policy.hours.end}."
    elif start is not None and _minutes(end) - _minutes(start) > policy.max_duration_hours * 60:
        e["endTime"] = f"A visit can last at most {policy.max_duration_hours} hours."
    return e
