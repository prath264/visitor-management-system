"""Live check of the Microsoft Entra ID app registration. Prints only OK / FAIL and Microsoft error codes,
never the tenant id, client id, secret or any token.

    uv run python -m app.scripts.entra_check            (reads backend/.env like the API does)

Steps: OpenID discovery for the tenant, signing keys, and a client-credentials token request (proves the
client id + secret are valid; the token is discarded). The redirect URI is only checked by Microsoft during a
real browser sign-in (AADSTS50011 there means it is not registered on the app).
"""

import re
import sys

import httpx

from app.core.config import get_settings

AADSTS = re.compile(r"AADSTS(\d{5,6})")
HINTS = {
    "50011": "redirect URI is not registered on the app (add it under Authentication > Web)",
    "700016": "client id not found in this tenant",
    "7000215": "client secret is wrong",
    "7000222": "client secret has expired",
    "90002": "tenant not found",
    "900023": "tenant id is not valid",
}


def _codes(text: str) -> list[str]:
    return sorted(set(AADSTS.findall(text)))


def _say(step: str, ok: bool, detail: str = "") -> bool:
    print(f"{'OK  ' if ok else 'FAIL'} {step}{' - ' + detail if detail else ''}")
    return ok


def _explain(codes: list[str]) -> str:
    return ", ".join(f"AADSTS{c}" + (f" ({HINTS[c]})" if c in HINTS else "") for c in codes) or "no error code"


def main() -> int:
    s = get_settings()
    missing = [n for n, v in (("tenant id", s.entra_tenant_id), ("client id", s.entra_client_id),
                              ("client secret", s.entra_client_secret.get_secret_value())) if not v]
    if missing:
        _say("settings", False, "missing " + ", ".join(missing))
        return 1
    _say("settings", True, "tenant id, client id and client secret are set")
    base = f"{s.entra_authority.rstrip('/')}/{s.entra_tenant_id}"
    ok = True
    with httpx.Client(timeout=s.entra_http_timeout_seconds) as http:
        try:
            r = http.get(f"{base}/v2.0/.well-known/openid-configuration")
        except httpx.HTTPError as exc:
            _say("discovery", False, f"network error {type(exc).__name__}")
            return 1
        if r.status_code != 200:
            _say("discovery", False, f"HTTP {r.status_code}, {_explain(_codes(r.text))}")
            return 1
        doc = r.json()
        _say("discovery", True, "tenant found")

        r = http.get(doc["jwks_uri"])
        ok &= _say("signing keys", r.status_code == 200 and bool(r.json().get("keys")), f"HTTP {r.status_code}")

        r = http.post(doc["token_endpoint"], data={
            "client_id": s.entra_client_id, "client_secret": s.entra_client_secret.get_secret_value(),
            "grant_type": "client_credentials", "scope": "https://graph.microsoft.com/.default"})
        body = r.json() if "json" in r.headers.get("content-type", "") else {}
        if r.status_code == 200 and body.get("access_token"):
            _say("client id + secret (client credentials)", True)
        else:
            codes = [str(c) for c in body.get("error_codes", [])] or _codes(r.text)
            ok &= _say("client id + secret (client credentials)", False,
                       f"HTTP {r.status_code} {body.get('error', '')}, {_explain(codes)}")
        del body

        # Microsoft checks the redirect URI only after a real user signs in, so it can't be probed here.
        note = "" if s.redirect_uri.startswith(("https://", "http://localhost")) else " (Entra needs https)"
        print(f"INFO redirect URI to register on the app (Web platform): {s.redirect_uri}{note}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
