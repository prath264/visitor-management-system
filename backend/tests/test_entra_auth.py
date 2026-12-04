"""Microsoft Entra ID sign-in. Microsoft is faked with an httpx MockTransport and a test RSA key:
no request leaves the machine and no real tenant value is used."""

import json
import time
from urllib.parse import parse_qs, urlparse

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.main import create_app
from app.modules.audit.models import AuditEvent
from app.modules.auth.entra import EntraClient, get_entra_client
from app.modules.directory.models import Employee

TENANT = "11111111-2222-3333-4444-555555555555"
CLIENT = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
SECRET = "fake-client-secret-for-tests"  # noqa: S105
AUTHORITY = "https://login.example.test"
ISSUER = f"{AUTHORITY}/{TENANT}/v2.0"


def _rsa():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


KEY, OTHER_KEY = _rsa(), _rsa()


def _jwk(key, kid):
    d = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    d.update(kid=kid, use="sig", alg="RS256")
    return d


class FakeMicrosoft:
    def __init__(self):
        self.keys = [_jwk(KEY, "k1")]
        self.claims: dict = {}
        self.sign_key, self.kid, self.alg = KEY, "k1", "RS256"
        self.token_error: dict | None = None
        self.down = False
        self.token_requests: list[dict] = []
        self.jwks_fetches = 0
        self.nonce = None

    def id_token(self):
        now = int(time.time())
        claims = {"iss": ISSUER, "aud": CLIENT, "tid": TENANT, "sub": "pairwise-sub", "oid": "oid-0001",
                  "iat": now, "nbf": now, "exp": now + 3600, "nonce": self.nonce, "name": "Asha Rao",
                  "preferred_username": "asha.rao@acme.example", "roles": ["VAMS.Reception"]}
        claims.update(self.claims)
        claims = {k: v for k, v in claims.items() if v is not None}
        key = "x" * 32 if self.alg == "HS256" else self.sign_key
        return jwt.encode(claims, key, algorithm=self.alg, headers={"kid": self.kid})

    def handler(self, request: httpx.Request) -> httpx.Response:
        if self.down:
            raise httpx.ConnectError("unreachable")
        path = request.url.path
        if path.endswith("/.well-known/openid-configuration"):
            return httpx.Response(200, json={
                "issuer": f"{AUTHORITY}/{{tenantid}}/v2.0",
                "authorization_endpoint": f"{AUTHORITY}/{TENANT}/oauth2/v2.0/authorize",
                "token_endpoint": f"{AUTHORITY}/{TENANT}/oauth2/v2.0/token",
                "jwks_uri": f"{AUTHORITY}/{TENANT}/discovery/v2.0/keys"})
        if path.endswith("/discovery/v2.0/keys"):
            self.jwks_fetches += 1
            return httpx.Response(200, json={"keys": self.keys})
        if path.endswith("/oauth2/v2.0/token"):
            form = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
            self.token_requests.append(form)
            if self.token_error:
                return httpx.Response(400, json=self.token_error)
            return httpx.Response(200, json={"id_token": self.id_token(), "access_token": "not-used",
                                             "token_type": "Bearer"})
        return httpx.Response(404)


@pytest.fixture
def ms():
    return FakeMicrosoft()


@pytest.fixture
def entra_env(monkeypatch):
    for k, v in {"VAMS_AUTH_MODE": "entra", "VAMS_ENTRA_TENANT_ID": TENANT, "VAMS_ENTRA_CLIENT_ID": CLIENT,
                 "VAMS_ENTRA_CLIENT_SECRET": SECRET, "VAMS_ENTRA_AUTHORITY": AUTHORITY,
                 "VAMS_PUBLIC_BASE_URL": "http://api.test", "VAMS_FRONTEND_BASE_URL": "http://app.test",
                 "VAMS_SESSION_SECRET": "s" * 40, "VAMS_ENTRA_DEFAULT_ROLES": ""}.items():
        monkeypatch.setenv(k, v)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def sso(entra_env, ms, db, clock):
    app = create_app()
    entra = EntraClient(get_settings(), transport=httpx.MockTransport(ms.handler))
    app.dependency_overrides[get_entra_client] = lambda: entra
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_now] = lambda: clock.now
    with TestClient(app, follow_redirects=False) as c:
        yield c


def start_login(sso, ms, next_path="/reception"):
    r = sso.get("/api/auth/login", params={"next": next_path})
    assert r.status_code == 302, r.text
    q = parse_qs(urlparse(r.headers["location"]).query)
    ms.nonce = q["nonce"][0]
    return q


def finish_login(sso, ms, **kw):
    q = start_login(sso, ms, **kw)
    return sso.get("/api/auth/callback", params={"code": "auth-code-1", "state": q["state"][0]})


def test_login_redirects_to_microsoft_with_pkce(sso, ms):
    r = sso.get("/api/auth/login")
    url = urlparse(r.headers["location"])
    q = parse_qs(url.query)
    assert f"{url.scheme}://{url.netloc}{url.path}" == f"{AUTHORITY}/{TENANT}/oauth2/v2.0/authorize"
    assert q["client_id"] == [CLIENT] and q["response_type"] == ["code"]
    assert q["redirect_uri"] == ["http://api.test/api/auth/callback"]
    assert q["code_challenge_method"] == ["S256"] and q["code_challenge"][0]
    assert "openid" in q["scope"][0]
    assert "vams_oidc" in r.cookies and SECRET not in r.headers["location"]


def test_full_sign_in_sets_session_and_maps_role(sso, ms, db):
    r = finish_login(sso, ms)
    assert r.status_code == 302, r.text
    assert r.headers["location"] == "http://app.test/reception"
    assert "httponly" in r.headers["set-cookie"].lower()
    sent = ms.token_requests[0]
    assert sent["client_secret"] == SECRET and sent["code"] == "auth-code-1" and sent["code_verifier"]
    me = sso.get("/api/auth/me")
    assert me.status_code == 200, me.text
    body = me.json()
    assert body["userId"] == "oid-0001" and body["roles"] == ["reception"] and body["name"] == "Asha Rao"
    assert body["allLocations"] is False and body["locationIds"] == []
    ev = db.scalar(select(AuditEvent).where(AuditEvent.action == "STAFF_SIGNED_IN"))
    assert ev.actor_id == "oid-0001" and ev.source == "ENTRA"


def test_host_is_matched_to_employee_directory_by_email(sso, ms, db):
    db.add(Employee(id="E2001", name="Asha Rao", department="HR", email="Asha.Rao@acme.example", active=True))
    db.flush()
    ms.claims = {"roles": ["Host"]}
    assert finish_login(sso, ms).status_code == 302
    assert sso.get("/api/auth/me").json()["userId"] == "E2001"


def test_admin_spans_all_locations(sso, ms):
    ms.claims = {"roles": ["admin"]}
    finish_login(sso, ms)
    assert sso.get("/api/auth/me").json()["allLocations"] is True


@pytest.mark.parametrize("claims", [
    {"aud": "someone-else"},
    {"iss": "https://login.example.test/other-tenant/v2.0"},
    {"tid": "other-tenant"},
    {"exp": int(time.time()) - 3600, "iat": int(time.time()) - 7200, "nbf": int(time.time()) - 7200},
    {"nonce": "replayed-nonce"},
    {"oid": None},
])
def test_bad_id_token_claims_are_refused(sso, ms, claims):
    ms.claims = claims
    r = finish_login(sso, ms)
    assert r.status_code == 401 and r.json()["error"]["code"] == "INVALID_ID_TOKEN"
    assert "vams_session" not in r.cookies


def test_token_signed_by_unknown_key_is_refused(sso, ms):
    ms.sign_key = OTHER_KEY  # same kid, wrong key
    r = finish_login(sso, ms)
    assert r.status_code == 401 and r.json()["error"]["code"] == "INVALID_ID_TOKEN"


def test_symmetric_alg_is_refused(sso, ms):
    ms.alg = "HS256"
    r = finish_login(sso, ms)
    assert r.json()["error"]["code"] == "INVALID_ID_TOKEN"


def test_rotated_signing_key_is_fetched_once(sso, ms):
    ms.sign_key, ms.kid = OTHER_KEY, "k2"
    start_login(sso, ms)  # discovery cached; keys not fetched yet
    ms.keys = [_jwk(KEY, "k1")]
    q = start_login(sso, ms)
    sso.get("/api/auth/callback", params={"code": "c", "state": q["state"][0]})  # caches k1 only -> refused
    ms.keys.append(_jwk(OTHER_KEY, "k2"))
    before = ms.jwks_fetches
    r = finish_login(sso, ms)
    assert r.status_code == 302, r.text
    assert ms.jwks_fetches == before + 1


def test_state_mismatch_is_refused(sso, ms):
    start_login(sso, ms)
    r = sso.get("/api/auth/callback", params={"code": "c", "state": "forged"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "SIGN_IN_EXPIRED"
    assert ms.token_requests == []


def test_callback_without_login_cookie_is_refused(sso, ms):
    r = sso.get("/api/auth/callback", params={"code": "c", "state": "s"})
    assert r.json()["error"]["code"] == "SIGN_IN_EXPIRED"


def test_user_without_vams_role_is_refused(sso, ms):
    ms.claims = {"roles": ["SomeOtherApp.Role"]}
    r = finish_login(sso, ms)
    assert r.status_code == 403 and r.json()["error"]["code"] == "NO_ROLE"


def test_default_roles_setting_grants_host(entra_env, monkeypatch, ms, db, clock):
    monkeypatch.setenv("VAMS_ENTRA_DEFAULT_ROLES", "host")
    get_settings.cache_clear()
    app = create_app()
    entra = EntraClient(get_settings(), transport=httpx.MockTransport(ms.handler))
    app.dependency_overrides.update({get_entra_client: lambda: entra, get_db: lambda: db,
                                     get_now: lambda: clock.now})
    ms.claims = {"roles": None}
    with TestClient(app, follow_redirects=False) as c:
        assert finish_login(c, ms).status_code == 302
        assert c.get("/api/auth/me").json()["roles"] == ["host"]


def test_microsoft_token_error_is_reported_without_secrets(sso, ms):
    ms.token_error = {"error": "invalid_client", "error_codes": [7000215],
                      "error_description": f"AADSTS7000215: Invalid client secret {SECRET}"}
    r = finish_login(sso, ms)
    assert r.status_code == 401
    err = r.json()["error"]
    assert err["code"] == "ENTRA_TOKEN_FAILED" and err["details"]["aadsts"] == [7000215]
    assert SECRET not in r.text


def test_microsoft_unreachable_is_502(sso, ms):
    ms.down = True
    r = sso.get("/api/auth/login")
    assert r.status_code == 502 and r.json()["error"]["code"] == "ENTRA_DISCOVERY_FAILED"


def test_open_redirect_is_blocked(sso, ms):
    r = finish_login(sso, ms, next_path="//evil.example/x")
    assert r.headers["location"] == "http://app.test/"


def test_dev_headers_are_ignored_in_entra_mode(sso):
    r = sso.get("/api/auth/me", headers={"X-Dev-User-Id": "adm01", "X-Dev-Roles": "admin"})
    assert r.status_code == 401


def test_tampered_session_cookie_is_refused(sso, ms):
    finish_login(sso, ms)
    token = sso.cookies.get("vams_session")
    sso.cookies.set("vams_session", token[:-3] + ("aaa" if not token.endswith("aaa") else "bbb"))
    assert sso.get("/api/auth/me").status_code == 401


def test_logout_clears_session(sso, ms):
    finish_login(sso, ms)
    assert sso.post("/api/auth/logout").status_code == 204
    assert sso.get("/api/auth/me").status_code == 401


def test_entra_mode_needs_session_secret():
    s = Settings(auth_mode="entra", app_env="dev", entra_tenant_id=TENANT, entra_client_id=CLIENT,
                 entra_client_secret=SECRET, session_secret="short")  # noqa: S106
    with pytest.raises(RuntimeError, match="VAMS_SESSION_SECRET"):
        s.validate_for_environment()


def test_entra_mode_needs_tenant_values():
    s = Settings(auth_mode="entra", app_env="dev", session_secret="s" * 40, entra_tenant_id="",
                 entra_client_id="", entra_client_secret="")
    with pytest.raises(RuntimeError, match="MS_TENANT_ID"):
        s.validate_for_environment()


def test_ms_variable_names_are_accepted(monkeypatch):
    monkeypatch.setenv("MS_TENANT_ID", TENANT)
    monkeypatch.setenv("MS_CLIENT_ID", CLIENT)
    monkeypatch.setenv("BACKEND_BASE_URL", "https://vams.acme.example")
    s = Settings(_env_file=None)
    assert s.entra_tenant_id == TENANT and s.entra_client_id == CLIENT
    assert s.redirect_uri == "https://vams.acme.example/api/auth/callback"


def test_login_is_not_offered_in_dev_mode(client):
    assert client.get("/api/auth/login").status_code == 404
