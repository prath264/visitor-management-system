"""Visitor token: a short-lived HS256 JWT issued after the mobile OTP is verified, sent back by the browser in the
X-Visitor-Token header. It names the verified mobile number and nothing else."""

from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends, Header

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.core.security import Principal

AUDIENCE = "vams-visitor"
HEADER = "X-Visitor-Token"


def issue(settings: Settings, mobile: str) -> tuple[str, int]:
    seconds = settings.visitor_token_minutes * 60
    now = datetime.now(UTC)  # real clock, like the staff session
    payload = {"sub": mobile, "aud": AUDIENCE, "iat": now, "exp": now + timedelta(seconds=seconds)}
    return jwt.encode(payload, settings.visitor_token_secret.get_secret_value(), algorithm="HS256"), seconds


def read(settings: Settings, token: str | None) -> str | None:
    """The verified mobile number, or None for a missing, forged or expired token."""
    if not token or len(token) > 1000:
        return None
    try:
        claims = jwt.decode(token, settings.visitor_token_secret.get_secret_value(), algorithms=["HS256"],
                            audience=AUDIENCE, options={"require": ["sub", "exp", "iat", "aud"]})
    except jwt.PyJWTError:
        return None
    return claims["sub"]


def session_ended() -> ApiError:
    return ApiError(401, "UNAUTHENTICATED", "Your session has ended. Verify your mobile number again.")


def visitor_mobile(settings: Annotated[Settings, Depends(get_settings)],
                   x_visitor_token: Annotated[str | None, Header()] = None) -> str:
    mobile = read(settings, x_visitor_token)
    if mobile is None:
        raise session_ended()
    return mobile


def visitor_actor(mobile: str, name: str | None = None) -> Principal:
    """Who did it, for the audit log. A visitor has no staff role and no locations."""
    return Principal(user_id=f"visitor:{mobile}", name=(name or f"Visitor {mobile[:2]}XXXXXX{mobile[-2:]}")[:120],
                     kind="visitor")
