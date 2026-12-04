"""Staff session cookie, issued after Microsoft sign-in.

The cookie holds a short JWT signed with VAMS_SESSION_SECRET (HS256): who the person is and the roles
mapped at sign-in. It is HttpOnly (scripts cannot read it), SameSite=Lax and Secure outside dev/test.
Roles are mapped again at every sign-in, so a role removed in Entra ends with the session.
"""

from datetime import UTC, datetime, timedelta

import jwt

from app.core.config import Settings

SESSION_COOKIE = "vams_session"
LOGIN_COOKIE = "vams_oidc"  # state, nonce and PKCE verifier between /login and /callback
LOGIN_COOKIE_PATH = "/api/auth"
LOGIN_MINUTES = 10
_AUDIENCE_SESSION = "vams-staff-session"
_AUDIENCE_LOGIN = "vams-oidc-login"


def _wall_clock() -> datetime:
    # Token expiry is checked against the real clock, never the business clock (app.core.clock).
    return datetime.now(UTC)


def _secret(settings: Settings) -> str:
    return settings.session_secret.get_secret_value()


def issue_session(settings: Settings, *, user_id: str, name: str, email: str | None,
                  roles: list[str], oid: str) -> tuple[str, int]:
    max_age = settings.session_hours * 3600
    now = _wall_clock()
    payload = {"sub": user_id, "name": name, "email": email, "roles": roles, "oid": oid,
               "aud": _AUDIENCE_SESSION, "iat": now, "exp": now + timedelta(seconds=max_age)}
    return jwt.encode(payload, _secret(settings), algorithm="HS256"), max_age


def read_session(settings: Settings, token: str) -> dict | None:
    try:
        return jwt.decode(token, _secret(settings), algorithms=["HS256"], audience=_AUDIENCE_SESSION,
                          options={"require": ["sub", "exp", "iat", "aud"]})
    except jwt.PyJWTError:
        return None


def issue_login_state(settings: Settings, *, state: str, nonce: str, verifier: str,
                      next_path: str) -> str:
    now = _wall_clock()
    payload = {"state": state, "nonce": nonce, "cv": verifier, "next": next_path, "aud": _AUDIENCE_LOGIN,
               "iat": now, "exp": now + timedelta(minutes=LOGIN_MINUTES)}
    return jwt.encode(payload, _secret(settings), algorithm="HS256")


def read_login_state(settings: Settings, token: str) -> dict | None:
    try:
        return jwt.decode(token, _secret(settings), algorithms=["HS256"], audience=_AUDIENCE_LOGIN,
                          options={"require": ["state", "nonce", "cv", "exp", "aud"]})
    except jwt.PyJWTError:
        return None
