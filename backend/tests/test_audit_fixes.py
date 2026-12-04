"""Regression tests for Lord's reception backend audit, findings 1 to 3."""

from sqlalchemy import select

from app.core.config import DEV_PASS_SECRET, Settings
from app.modules.audit.models import AuditEvent
from tests.conftest import ADMIN, OPEN_DESK, RECEPTION
from tests.test_reception import approved_visit, register

# ------------------------------------------------------------------ #1 fail-closed settings


def test_settings_default_to_prod_and_entra(monkeypatch):
    for var in ("VAMS_APP_ENV", "VAMS_AUTH_MODE", "VAMS_PASS_SIGNING_SECRET"):
        monkeypatch.delenv(var, raising=False)
    s = Settings(_env_file=None)
    assert s.app_env == "prod" and s.auth_mode == "entra"
    try:
        s.validate_for_environment()
    except RuntimeError as e:
        assert "VAMS_PASS_SIGNING_SECRET" in str(e)
    else:
        raise AssertionError("an unconfigured server must refuse to start")


def test_dev_mode_refused_in_prod():
    s = Settings(_env_file=None, app_env="prod", auth_mode="dev", pass_signing_secret="x" * 32)
    try:
        s.validate_for_environment()
    except RuntimeError as e:
        assert "AUTH_MODE=dev" in str(e)
    else:
        raise AssertionError("dev sign-in must be refused in prod")
    assert DEV_PASS_SECRET  # still the dev-only default


def test_dev_headers_rejected_when_auth_mode_is_entra(client, monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setenv("VAMS_AUTH_MODE", "entra")
    get_settings.cache_clear()
    r = client.get("/api/reception/summary", headers={**RECEPTION, "X-Dev-Roles": "admin"})
    # Entra mode ignores X-Dev-* headers: without a Microsoft session cookie the caller is signed out.
    assert r.status_code == 401 and r.json()["error"]["code"] == "UNAUTHENTICATED"
    get_settings.cache_clear()


# ------------------------------------------------------------------ #2 location scope


def test_check_in_at_wrong_location_denied_and_audited(client, walk_in, db):
    v = approved_visit(client, walk_in)  # HO-MAIN
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": v["passToken"]},
                    headers=OPEN_DESK)
    assert r.status_code == 409 and r.json()["error"]["code"] == "WRONG_LOCATION"
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "CHECK_IN_DENIED",
                                            AuditEvent.entity_id == v["id"]))
    assert ev is not None and ev.reason_code == "REJ-06" and ev.remarks == "WRONG_LOCATION"
    # Still usable at its own site.
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "passToken": v["passToken"]},
                    headers=RECEPTION)
    assert r.status_code == 200 and r.json()["status"] == "CHECKED_IN"


def test_check_out_at_wrong_location_refused(client, walk_in):
    v = approved_visit(client, walk_in)
    client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": v["id"]}, headers=RECEPTION)
    r = client.post("/api/reception/check-out", json={"requestId": v["id"]}, headers=OPEN_DESK)
    assert r.status_code == 409 and r.json()["error"]["code"] == "WRONG_LOCATION"


def test_staff_without_location_can_do_nothing(client, walk_in):
    v = approved_visit(client, walk_in)
    nowhere = {k: v_ for k, v_ in RECEPTION.items() if k != "X-Dev-Locations"}
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": v["id"]}, headers=nowhere)
    assert r.status_code == 409 and r.json()["error"]["code"] == "WRONG_LOCATION"
    assert client.get("/api/reception/visits", headers=nowhere).json()["total"] == 0


def test_reads_and_decisions_are_scoped(client, walk_in):
    vid = register(client, walk_in()).json()["id"]  # HO-MAIN, pending host approval
    assert client.get("/api/reception/visits", headers=OPEN_DESK).json()["total"] == 0
    assert client.get("/api/reception/expected", headers=OPEN_DESK).json() == []
    assert client.get(f"/api/reception/visits/{vid}", headers=OPEN_DESK).status_code == 404
    r = client.get("/api/reception/summary", params={"locationId": "HO-MAIN"}, headers=OPEN_DESK)
    assert r.status_code == 403 and r.json()["error"]["code"] == "LOCATION_FORBIDDEN"
    r = client.post("/api/reception/visits", json=walk_in(), headers=OPEN_DESK)
    assert r.status_code == 403 and r.json()["error"]["code"] == "LOCATION_FORBIDDEN"
    # Admin spans every location.
    assert client.get("/api/reception/visits", headers=ADMIN).json()["total"] == 1


# ------------------------------------------------------------------ #3 no tokens in reads


def test_lists_and_detail_never_return_pass_tokens(client, walk_in):
    v = approved_visit(client, walk_in)
    assert v["passToken"]  # issued just now, returned once to the desk that issued it
    page = client.get("/api/reception/visits", headers=RECEPTION).json()
    assert page["items"] and all(x["passToken"] is None for x in page["items"])
    assert all(x["passToken"] is None for x in client.get("/api/reception/expected", headers=RECEPTION).json())
    assert client.get(f"/api/reception/visits/{v['id']}", headers=RECEPTION).json()["passToken"] is None
    r = client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": v["id"]}, headers=RECEPTION)
    assert r.json()["passToken"] is None


def test_reprint_returns_token_and_is_audited(client, walk_in, db):
    v = approved_visit(client, walk_in)
    r = client.post(f"/api/reception/visits/{v['id']}/pass/reprint", headers=RECEPTION)
    assert r.status_code == 200 and r.json()["passToken"] == v["passToken"]
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "PASS_REPRINTED", AuditEvent.entity_id == v["id"]))
    assert ev is not None and ev.actor_id == "rcp01"
    assert client.post(f"/api/reception/visits/{v['id']}/pass/reprint", headers=OPEN_DESK).status_code == 404
    client.post("/api/reception/check-in", json={"identityCheck": "PASS", "requestId": v["id"]}, headers=RECEPTION)
    r = client.post(f"/api/reception/visits/{v['id']}/pass/reprint", headers=RECEPTION)
    assert r.status_code == 409  # a used pass is not reprinted
