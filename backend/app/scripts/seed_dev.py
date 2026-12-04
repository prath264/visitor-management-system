"""Adds the placeholder locations and hosts from the frontend mocks to a DEV database.

Insert-only: existing rows are left untouched and nothing is deleted. A location that has no policy yet
gets version 1; a location that already has one keeps it. Refuses to run outside dev.
Usage:  uv run python -m app.scripts.seed_dev
"""

from datetime import UTC, datetime

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_engine
from app.core.security import Principal, Role
from app.modules.directory.models import Employee
from app.modules.locations.models import Location
from app.modules.locations.service import current_policy, set_policy

SEEDER = Principal(user_id="seed_dev", name="Dev seed script", roles=frozenset({Role.ADMIN}), location_ids=None)

LOCATIONS = [
    {"id": "HO-MAIN", "name": "Acme Head Office", "location_type": "office", "policy": {
        "fields": {
            "building": {"show": True, "required": True, "options": ["Tower A", "Tower B", "Annexe"]},
            "gate": {"show": True, "required": True, "options": ["Gate 1 (Main)", "Gate 2 (Service road)"]},
        }}},
    {"id": "DEPOT-NORTH", "name": "North Depot", "location_type": "depot", "policy": {
        "fields": {
            "building": {"show": True, "required": False,
                         "options": ["Admin Block", "Workshop", "Stabling Yard Office"]},
            "gate": {"show": True, "required": True, "options": ["Depot Main Gate"]},
            "idProof": {"show": True, "required": True,
                        "types": ["Aadhaar", "PAN", "Driving Licence", "Passport", "Voter ID"]},
        },
        "hours": {"start": "08:00", "end": "17:00"}, "maxDurationHours": 6}},
    {"id": "STN-SOUTH", "name": "South Station", "location_type": "station", "policy": {
        "booking": {"maxDaysAhead": 30, "sameDayAllowed": False, "minLeadMinutes": 60}}},
]

HOSTS = [
    ("E1001", "Priya Nair", "Planning"), ("E1002", "Rahul Deshmukh", "Civil Engineering"),
    ("E1003", "Anita Kulkarni", "Human Resources"), ("E1004", "Sanjay Patil", "Rolling Stock"),
    ("E1005", "Meera Iyer", "Finance"), ("E1006", "Vikram Joshi", "Security"),
    ("E1007", "Farhan Shaikh", "Information Technology"), ("E1008", "Pooja Rane", "Procurement"),
]


def main() -> None:
    settings = get_settings()
    if settings.app_env != "dev":
        raise SystemExit(f"seed_dev only runs with VAMS_APP_ENV=dev (now {settings.app_env}).")
    now = datetime.now(UTC)
    added = 0
    with Session(get_engine()) as db, db.begin():
        for loc in LOCATIONS:
            fields = {k: v for k, v in loc.items() if k != "policy"}
            db.execute(insert(Location).values(active=True, **fields).on_conflict_do_nothing())
            if current_policy(db, loc["id"]) is None:
                set_policy(db, SEEDER, now, loc["id"], loc["policy"], "Dev seed: initial policy", source="SEED")
                added += 1
        for hid, name, dept in HOSTS:
            db.execute(insert(Employee).values(id=hid, name=name, department=dept, active=True)
                       .on_conflict_do_nothing())
    print(f"Seeded {len(LOCATIONS)} locations ({added} new policies) and {len(HOSTS)} hosts (existing rows kept).")


if __name__ == "__main__":
    main()
