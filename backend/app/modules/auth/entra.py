"""Microsoft Entra ID (M365) OpenID Connect client: authorization-code flow with PKCE.

Every Microsoft URL comes from the tenant's discovery document under settings.entra_authority, so an
air-gapped cluster can point the authority at an egress proxy or mirror. Outbound HTTP honours the
standard HTTPS_PROXY / SSL_CERT_FILE variables. Secrets and tokens are never logged.
"""

import base64
import hashlib
import secrets
import threading
import time
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx
import jwt

from app.core.config import Settings
from app.core.errors import ApiError

# Discovery and signing keys are cached; an unknown key id forces one refresh (Microsoft rotates keys).
CACHE_SECONDS = 3600
CLOCK_SKEW_SECONDS = 120


def _upstream_error(code: str, message: str = "Microsoft sign-in is not reachable. Please try again.") -> ApiError:
    return ApiError(502, code, message)


def invalid_token() -> ApiError:
    return ApiError(401, "INVALID_ID_TOKEN", "Microsoft sign-in could not be verified. Please sign in again.")


@dataclass(frozen=True)
class AuthRequest:
    url: str
    state: str
    nonce: str
    code_verifier: str


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


class EntraClient:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.settings = settings
        self._http = httpx.Client(transport=transport, timeout=settings.entra_http_timeout_seconds)
        self._lock = threading.Lock()
        self._discovery: tuple[float, dict] | None = None
        self._jwks: tuple[float, jwt.PyJWKSet] | None = None

    @property
    def discovery_url(self) -> str:
        s = self.settings
        return f"{s.entra_authority.rstrip('/')}/{s.entra_tenant_id}/v2.0/.well-known/openid-configuration"

    def _get_json(self, url: str, code: str) -> dict:
        try:
            r = self._http.get(url)
        except httpx.HTTPError as exc:
            raise _upstream_error(code) from exc
        if r.status_code != 200:
            raise _upstream_error(code)
        return r.json()

    def discovery(self) -> dict:
        with self._lock:
            if self._discovery and time.monotonic() - self._discovery[0] < CACHE_SECONDS:
                return self._discovery[1]
        doc = self._get_json(self.discovery_url, "ENTRA_DISCOVERY_FAILED")
        for key in ("issuer", "authorization_endpoint", "token_endpoint", "jwks_uri"):
            if not doc.get(key):
                raise _upstream_error("ENTRA_DISCOVERY_FAILED")
        with self._lock:
            self._discovery = (time.monotonic(), doc)
        return doc

    def _keys(self, refresh: bool = False) -> jwt.PyJWKSet:
        with self._lock:
            if not refresh and self._jwks and time.monotonic() - self._jwks[0] < CACHE_SECONDS:
                return self._jwks[1]
        data = self._get_json(self.discovery()["jwks_uri"], "ENTRA_KEYS_FAILED")
        try:
            keyset = jwt.PyJWKSet.from_dict(data)
        except jwt.PyJWKError as exc:
            raise _upstream_error("ENTRA_KEYS_FAILED") from exc
        with self._lock:
            self._jwks = (time.monotonic(), keyset)
        return keyset

    def _signing_key(self, kid: str) -> jwt.PyJWK:
        for refresh in (False, True):
            for key in self._keys(refresh=refresh).keys:
                if key.key_id == kid:
                    return key
        raise invalid_token()

    def authorization_request(self, login_hint: str | None = None) -> AuthRequest:
        s = self.settings
        state, nonce = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        verifier = secrets.token_urlsafe(48)
        params = {
            "client_id": s.entra_client_id,
            "response_type": "code",
            "redirect_uri": s.redirect_uri,
            "response_mode": "query",
            "scope": "openid profile email",
            "state": state,
            "nonce": nonce,
            "code_challenge": _pkce_challenge(verifier),
            "code_challenge_method": "S256",
        }
        if login_hint:
            params["login_hint"] = login_hint
        url = self.discovery()["authorization_endpoint"] + "?" + urlencode(params)
        return AuthRequest(url=url, state=state, nonce=nonce, code_verifier=verifier)

    def exchange_code(self, code: str, code_verifier: str) -> str:
        """Swap the authorization code for tokens and return the raw ID token (not yet validated)."""
        s = self.settings
        form = {
            "client_id": s.entra_client_id,
            "client_secret": s.entra_client_secret.get_secret_value(),
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": s.redirect_uri,
            "code_verifier": code_verifier,
            "scope": "openid profile email",
        }
        try:
            r = self._http.post(self.discovery()["token_endpoint"], data=form)
        except httpx.HTTPError as exc:
            raise _upstream_error("ENTRA_TOKEN_FAILED") from exc
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        if r.status_code != 200 or not body.get("id_token"):
            # Microsoft's error codes (AADSTS...) are safe to show; the description can echo request data.
            codes = body.get("error_codes") or []
            raise ApiError(401, "ENTRA_TOKEN_FAILED", "Microsoft sign-in did not complete. Please sign in again.",
                           {"error": body.get("error", "unknown"), "aadsts": [int(c) for c in codes][:3]})
        return body["id_token"]

    def validate_id_token(self, id_token: str, nonce: str) -> dict:
        """Check signature (tenant keys, RS256 only), issuer, audience, tenant, expiry and nonce."""
        s = self.settings
        try:
            header = jwt.get_unverified_header(id_token)
        except jwt.PyJWTError as exc:
            raise invalid_token() from exc
        if header.get("alg") != "RS256" or not header.get("kid"):
            raise invalid_token()
        key = self._signing_key(header["kid"])
        issuer = self.discovery()["issuer"].replace("{tenantid}", s.entra_tenant_id)
        try:
            claims = jwt.decode(
                id_token, key=key.key, algorithms=["RS256"], audience=s.entra_client_id, issuer=issuer,
                leeway=CLOCK_SKEW_SECONDS, options={"require": ["exp", "iat", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError as exc:
            raise invalid_token() from exc
        if claims.get("tid") != s.entra_tenant_id or not claims.get("oid"):
            raise invalid_token()
        if not nonce or not secrets.compare_digest(str(claims.get("nonce", "")), nonce):
            raise invalid_token()
        return claims


_client: EntraClient | None = None
_client_lock = threading.Lock()


def get_entra_client() -> EntraClient:
    """One shared client per process (FastAPI dependency; tests override it)."""
    from app.core.config import get_settings

    global _client
    with _client_lock:
        if _client is None or _client.settings is not get_settings():
            _client = EntraClient(get_settings())
        return _client
