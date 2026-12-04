"""Tests run against a real PostgreSQL database named by VAMS_TEST_DATABASE_URL.

The suite migrates it with Alembic (so the migration itself is tested) and runs each test inside a
transaction that is rolled back. Use a throwaway database only: never point this at real data.
"""

import os
from datetime import datetime

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from alembic import command

TEST_URL = os.environ.get("VAMS_TEST_DATABASE_URL")
if not TEST_URL:
    pytest.exit("Set VAMS_TEST_DATABASE_URL to a throwaway PostgreSQL database (name must end in _test).", 2)
if not TEST_URL.split("?")[0].endswith("_test"):
    pytest.exit("Refusing to run: the test database name must end in _test.", 2)

os.environ["VAMS_APP_ENV"] = "test"
os.environ["VAMS_AUTH_MODE"] = "dev"
os.environ["VAMS_DATABASE_URL"] = TEST_URL
os.environ.setdefault("VAMS_PASS_SIGNING_SECRET", "test-secret-0123456789")
# Tests never send real email: log mode only (send is refused in test anyway).
os.environ["VAMS_MAIL_MODE"] = "log"
# Visitor OTP: a fixed dev code, so tests can sign in without SMS.
os.environ["VAMS_OTP_DEV_CODE"] = "123456"

from app.core.clock import get_now, local_tz  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.core.db import get_db  # noqa: E402
from app.main import create_app  # noqa: E402
from app.modules.directory.models import Employee  # noqa: E402
from app.modules.locations.models import Location, LocationPolicy  # noqa: E402

SECURITY = {"X-Dev-User-Id": "sec01", "X-Dev-User-Name": "Gate Officer", "X-Dev-Roles": "security",
            "X-Dev-Locations": "HO-MAIN,OPEN,NO-WALKIN,SEC"}
RECEPTION = {"X-Dev-User-Id": "rcp01", "X-Dev-User-Name": "Reception One", "X-Dev-Roles": "reception",
             "X-Dev-Locations": "HO-MAIN,OPEN,NO-WALKIN,SEC"}
# A reception desk assigned to one site only (Lord finding #2: staff are scoped to their location).
OPEN_DESK = {"X-Dev-User-Id": "rcp02", "X-Dev-User-Name": "Open Office Desk", "X-Dev-Roles": "reception",
             "X-Dev-Locations": "OPEN"}
ADMIN = {"X-Dev-User-Id": "adm01", "X-Dev-User-Name": "Admin", "X-Dev-Roles": "admin"}
HOST_ONLY = {"X-Dev-User-Id": "E1001", "X-Dev-User-Name": "Priya Nair", "X-Dev-Roles": "host"}


@pytest.fixture(scope="session")
def engine(tmp_path_factory):
    get_settings.cache_clear()
    eng = create_engine(TEST_URL)
    with eng.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    cfg = Config("alembic.ini")
    cfg.attributes["database_url"] = TEST_URL
    command.upgrade(cfg, "head")
    yield eng
    eng.dispose()


@pytest.fixture
def db(engine):
    conn = engine.connect()
    trans = conn.begin()
    session = Session(bind=conn, join_transaction_mode="create_savepoint", expire_on_commit=False)
    yield session
    session.close()
    trans.rollback()
    conn.close()


class Clock:
    def __init__(self):
        self.now = datetime(2026, 12, 1, 10, 0, tzinfo=local_tz())

    def set(self, *args):
        self.now = datetime(*args, tzinfo=local_tz())


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def client(db, clock, tmp_path, monkeypatch):
    monkeypatch.setenv("VAMS_PHOTO_DIR", str(tmp_path / "photos"))
    get_settings.cache_clear()
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_now] = lambda: clock.now
    with TestClient(app) as c:
        yield c
    get_settings.cache_clear()


POLICIES = {
    "HO-MAIN": {"fields": {"building": {"show": True, "required": True, "options": ["Tower A", "Tower B"]},
                          "gate": {"show": True, "required": True, "options": ["Gate 1 (Main)"]}}},
    "OPEN": {"hostApprovalRequired": False, "fields": {"photo": {"show": True, "required": False}}},
    "NO-WALKIN": {"walkInAllowed": False},
    # Host approval, then the security step.
    "SEC": {"securityApprovalRequired": True, "fields": {"photo": {"show": True, "required": False}}},
}


@pytest.fixture
def seed(db):
    db.add_all([
        Location(id="HO-MAIN", name="Acme Head Office", active=True, location_type="office"),
        Location(id="OPEN", name="Open Office", active=True, location_type="office"),
        Location(id="NO-WALKIN", name="No Walk-in Site", active=True, location_type="station"),
        Location(id="SEC", name="Secure Depot", active=True, location_type="depot"),
        Employee(id="E1001", name="Priya Nair", department="Planning", active=True),
        Employee(id="E1009", name="Former Staff", department="Planning", active=False),
    ])
    db.flush()
    start = datetime(2026, 11, 1, tzinfo=local_tz())
    db.add_all([LocationPolicy(location_id=k, version=1, rules=v, effective_from=start, created_by="test")
                for k, v in POLICIES.items()])
    db.flush()


JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100


@pytest.fixture
def photo_key(client):
    r = client.post("/api/reception/photo", headers=RECEPTION, files={"photo": ("p.jpg", JPEG, "image/jpeg")})
    assert r.status_code == 201, r.text
    return r.json()["photoKey"]


@pytest.fixture
def walk_in(seed, photo_key):
    def make(**over):
        body = {
            "locationId": "HO-MAIN", "building": "Tower A", "gate": "Gate 1 (Main)",
            "fullName": "Amit Deshpande", "mobile": "9876543210", "email": "amit@example.com",
            "company": "L&T", "hostId": "E1001", "purpose": "Official meeting",
            "date": "2026-12-01", "startTime": "10:00", "endTime": "11:30", "photoKey": photo_key,
        }
        body.update(over)
        return body
    return make
