"""Host directory: M365 sync (Graph faked with an httpx MockTransport) and the host search."""

from datetime import datetime

import httpx
import pytest
from sqlalchemy import select

from app.core.clock import local_tz
from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.modules.audit.models import AuditEvent
from app.modules.directory.m365 import GraphClient
from app.modules.directory.models import Employee
from app.modules.directory.router import get_graph_client
from app.modules.directory.service import sync_directory
from tests.conftest import ADMIN, RECEPTION

NOW = datetime(2026, 12, 2, 9, 0)
OID = "11111111-2222-3333-4444-{:012d}"


def user(n, name, dept="Planning", enabled=True, user_type="Member", mail=None):
    return {"id": OID.format(n), "displayName": name, "department": dept, "mail": mail or f"u{n}@acme.example",
            "userPrincipalName": f"u{n}@acme.onmicrosoft.com", "accountEnabled": enabled, "userType": user_type}


def cfg(**over) -> Settings:
    base = dict(app_env="test", auth_mode="dev", entra_tenant_id="t", entra_client_id="c",
                entra_client_secret="s")  # noqa: S106
    return Settings(**{**base, **over})


def now():
    return NOW.replace(tzinfo=local_tz())


def m365_rows(db):
    return {e.id: e for e in db.scalars(select(Employee).where(Employee.source == "m365"))}


def test_sync_adds_updates_and_deactivates(db, seed):
    s = cfg()
    res = sync_directory(db, s, [user(1, "Asha Menon"), user(2, "Ravi Kumar", "IT"), user(3, "Old Account"),
                                 user(4, "Guest Vendor", user_type="Guest"), {"id": "", "displayName": "x"}],
                         now=now())
    assert (res.seen, res.added, res.skipped, res.active) == (5, 3, 2, 3)
    rows = m365_rows(db)
    assert rows[OID.format(1)].email == "u1@acme.example" and rows[OID.format(2)].department == "IT"

    # Ravi changes department, user 3 is disabled in M365, user 1 is gone, user 5 joins. Force: 2 of 3 leave.
    res = sync_directory(db, s, [user(2, "Ravi Kumar", "Finance"), user(3, "Old Account", enabled=False),
                                 user(5, "Neha Shah")], now=now(), force=True)
    assert (res.added, res.updated, res.deactivated) == (1, 1, 2)
    rows = m365_rows(db)
    assert not rows[OID.format(1)].active and not rows[OID.format(3)].active and rows[OID.format(2)].active
    # Dev-seeded rows are never touched by the sync.
    assert db.get(Employee, "E1001").active and db.get(Employee, "E1001").source == "manual"
    actions = db.scalars(select(AuditEvent.action).where(AuditEvent.entity_type == "directory")).all()
    assert actions == ["DIRECTORY_SYNCED", "DIRECTORY_SYNCED"]


def test_sync_safety_stop_and_empty_answer(db, seed):
    s = cfg()
    sync_directory(db, s, [user(n, f"Person {n}") for n in range(1, 11)], now=now())
    with pytest.raises(ApiError) as err:  # 3 of 10 would go: over the 20% limit
        sync_directory(db, s, [user(n, f"Person {n}") for n in range(1, 8)], now=now())
    assert err.value.code == "DIRECTORY_SYNC_GUARD"
    assert all(e.active for e in m365_rows(db).values())
    with pytest.raises(ApiError) as err:
        sync_directory(db, s, [], now=now(), force=True)
    assert err.value.code == "DIRECTORY_EMPTY"


def test_sync_reactivates(db, seed):
    s = cfg()
    sync_directory(db, s, [user(1, "Asha Menon"), user(2, "Ravi Kumar", enabled=False)], now=now())
    res = sync_directory(db, s, [user(1, "Asha Menon"), user(2, "Ravi Kumar")], now=now())
    assert res.reactivated == 1 and m365_rows(db)[OID.format(2)].active


class FakeGraph:
    def __init__(self, pages, users_status=200, token_status=200):
        self.pages, self.users_status, self.token_status = pages, users_status, token_status
        self.calls = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(str(request.url))
        if request.url.path.endswith("/oauth2/v2.0/token"):
            assert b"scope=https%3A%2F%2Fgraph.microsoft.com%2F.default" in request.content
            if self.token_status != 200:
                return httpx.Response(self.token_status, json={"error": "invalid_client"})
            return httpx.Response(200, json={"access_token": "tok", "token_type": "Bearer"})
        assert request.headers["authorization"] == "Bearer tok"
        assert request.method == "GET" and request.url.path.endswith("/users")
        if self.users_status != 200:
            return httpx.Response(self.users_status, json={"error": {"code": "Authorization_RequestDenied"}})
        page = int(request.url.params.get("page", "0"))
        body = {"value": self.pages[page]}
        if page + 1 < len(self.pages):
            body["@odata.nextLink"] = f"https://graph.microsoft.com/v1.0/users?page={page + 1}"
        return httpx.Response(200, json=body)


def graph_client(fake):
    return GraphClient(cfg(), transport=httpx.MockTransport(fake.handler))


def test_graph_client_pages_and_errors():
    fake = FakeGraph([[user(1, "A One")], [user(2, "B Two")]])
    assert [u["displayName"] for u in graph_client(fake).users()] == ["A One", "B Two"]
    assert "%24select=" in fake.calls[1] or "$select=" in fake.calls[1]

    for fake, code in ((FakeGraph([[]], users_status=403), "GRAPH_FORBIDDEN"),
                       (FakeGraph([[]], token_status=401), "GRAPH_TOKEN_FAILED")):
        with pytest.raises(ApiError) as err:
            list(graph_client(fake).users())
        assert err.value.code == code

    with pytest.raises(ApiError) as err:
        GraphClient(cfg(entra_client_secret=""))
    assert err.value.code == "DIRECTORY_SYNC_NOT_CONFIGURED"


def test_graph_client_refuses_foreign_next_link():
    def handler(request):
        if request.url.path.endswith("/token"):
            return httpx.Response(200, json={"access_token": "tok"})
        assert request.url.host == "graph.microsoft.com"
        return httpx.Response(200, json={"value": [], "@odata.nextLink": "https://evil.example/users?p=1"})

    with pytest.raises(ApiError) as err:
        list(GraphClient(cfg(), transport=httpx.MockTransport(handler)).users())
    assert err.value.code == "GRAPH_BAD_PAGE"


def test_admin_sync_endpoint(client, db, seed):
    fake = FakeGraph([[user(1, "Asha Menon", "Signalling")]])
    client.app.dependency_overrides[get_graph_client] = lambda: graph_client(fake)
    assert client.post("/api/admin/directory/sync", headers=RECEPTION).status_code == 403
    r = client.post("/api/admin/directory/sync", headers=ADMIN)
    assert r.status_code == 200, r.text
    assert r.json()["added"] == 1
    hits = client.get("/api/hosts/search", params={"q": "menon asha"}, headers=RECEPTION).json()
    assert hits == [{"id": OID.format(1), "name": "Asha Menon", "department": "Signalling"}]

    client.app.dependency_overrides[get_graph_client] = lambda: graph_client(FakeGraph([[]], users_status=403))
    r = client.post("/api/admin/directory/sync", headers=ADMIN)
    assert r.status_code == 502 and r.json()["error"]["code"] == "GRAPH_FORBIDDEN"


def test_host_search_for_visitors(client, seed):
    from app.modules.visitor.tokens import issue

    token, _ = issue(get_settings(), "9876543210")
    assert client.get("/api/hosts/search", params={"q": "priya"}).status_code == 401
    assert client.get("/api/hosts/search", params={"q": "priya"},
                      headers={"X-Visitor-Token": "forged"}).status_code == 401
    r = client.get("/api/hosts/search", params={"q": "priya"}, headers={"X-Visitor-Token": token})
    assert r.status_code == 200 and [h["name"] for h in r.json()] == ["Priya Nair"]
    assert client.get("/api/hosts/search", params={"q": "former"},
                      headers={"X-Visitor-Token": token}).json() == []


def test_mock_visitor_token_still_works_in_dev(client, seed):
    # Regression: the frontend on main signs visitors in with the mock OTP; host search must keep working in dev.
    r = client.get("/api/hosts/search", params={"q": "priya"}, headers={"X-Visitor-Token": "mock.9876543210"})
    assert r.status_code == 200 and [h["name"] for h in r.json()] == ["Priya Nair"]


def test_mock_visitor_token_refused_outside_dev(client, seed):
    client.app.dependency_overrides[get_settings] = lambda: cfg(app_env="staging", auth_mode="entra",
                                                                 session_secret="x" * 40)
    r = client.get("/api/hosts/search", params={"q": "priya"}, headers={"X-Visitor-Token": "mock.9876543210"})
    assert r.status_code == 401
