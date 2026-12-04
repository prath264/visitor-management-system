"""Checks shared by every way a visit is requested: the visitor portal and the reception desk.

The backend re-checks everything the form checks (master doc section 20), against the location's current
policy version, and the visit keeps that version (decision D2).
"""

from datetime import datetime

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError
from app.modules.directory.models import Employee
from app.modules.locations.models import Location
from app.modules.locations.models import LocationPolicy as PolicyRow
from app.modules.locations.policy import LocationPolicy, parse_policy, validate_schedule
from app.modules.locations.service import current_policy
from app.modules.storage.photos import photo_exists
from app.modules.visits.models import Visit, VisitStatus
from app.modules.visits.schemas import VisitIn

SCHEDULE_FIELDS = {"date", "startTime", "endTime"}


def location_and_policy(db: Session, location_id: str) -> tuple[Location, PolicyRow, LocationPolicy]:
    location = db.get(Location, location_id)
    policy_row = current_policy(db, location_id) if location is not None else None
    if location is None or not location.active or policy_row is None:
        raise ApiError(422, "VALIDATION_ERROR", "Some fields are not valid.",
                       {"fields": {"locationId": "Select a valid Acme location."}})
    return location, policy_row, parse_policy(policy_row.rules)


def raise_if_errors(errors: dict[str, str]) -> None:
    if errors:
        code = "POLICY_VIOLATION" if set(errors) <= SCHEDULE_FIELDS else "VALIDATION_ERROR"
        raise ApiError(422, code, next(iter(errors.values())), {"fields": errors})


def check_new_visit(db: Session, settings: Settings, now: datetime, data: VisitIn, *,
                    walk_in: bool) -> tuple[Location, PolicyRow, LocationPolicy]:
    """Raises 422 with details.fields on any problem; returns the location and the policy version used."""
    location, policy_row, policy = location_and_policy(db, data.location_id)
    if walk_in and not policy.walk_in_allowed:
        raise ApiError(422, "POLICY_VIOLATION", "Walk-in registration is not allowed at this location.")

    errors = field_errors(db, settings, policy, data, email=data.email, company=data.company, walk_in=walk_in)
    if data.purpose == "Other" and not data.purpose_other:
        errors["purposeOther"] = "Describe the purpose of the visit."
    errors.update(validate_schedule(data.date, data.start_time, data.end_time, policy, now, walk_in=walk_in))
    raise_if_errors(errors)
    return location, policy_row, policy


def field_errors(db: Session, settings: Settings, policy: LocationPolicy, v: VisitIn | Visit, *,
                 email: str | None, company: str | None, walk_in: bool) -> dict[str, str]:
    """Policy field rules and the host check. `v` is a VisitIn or a stored Visit (a reschedule moves the visit to
    the location's current policy, so it must still meet it)."""
    errors: dict[str, str] = {}
    f = policy.fields
    if v.visit_type not in policy.visit_types:
        errors["visitType"] = "This visit type is not allowed at this location."
    for name, rule, value in (("building", f.building, v.building), ("gate", f.gate, v.gate)):
        if rule.show and rule.required and not value:
            errors[name] = f"Select the {name}."
        if value and rule.options and value not in rule.options:
            errors[name] = f"Select a valid {name}."
    if f.email.show and f.email.required and not email:
        errors["email"] = "Enter a valid email address. The pass is sent here."
    if f.company.show and f.company.required and not company:
        errors["company"] = 'Enter the company, or "Individual".'
    if f.photo.show and f.photo.required and not v.photo_key:
        errors["photo"] = "Take a live photo to continue."
    if v.photo_key and not photo_exists(settings, v.photo_key):
        errors["photo"] = "The photo was not found. Please retake it."
    if f.id_proof.show and f.id_proof.required:
        # ID proof capture is not built yet (agreed: a live photo is enough for Normal Visitor).
        where = "reception registration" if walk_in else "online registration"
        errors["idProof"] = f"This location needs ID proof, which {where} does not support yet."
    host = db.get(Employee, v.host_id)
    if host is None or not host.active:
        errors["hostId"] = "Select the Acme staff member the visitor is meeting."
    return errors


def first_status(policy: LocationPolicy) -> VisitStatus:
    if policy.host_approval_required:
        return VisitStatus.PENDING_HOST_APPROVAL
    if policy.security_approval_required:
        return VisitStatus.PENDING_SECURITY_APPROVAL
    return VisitStatus.APPROVED


def purpose_text(data: VisitIn) -> str:
    return f"Other: {data.purpose_other}" if data.purpose == "Other" else data.purpose
