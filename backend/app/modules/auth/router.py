"""Staff sign-in with Microsoft 365 (Entra ID).

GET  /api/auth/login     -> 302 to Microsoft (state, nonce, PKCE kept in a short signed cookie)
GET  /api/auth/callback  -> code exchange, ID token validation, role mapping, session cookie, 302 to the app
POST /api/auth/logout    -> clears the session cookie
GET  /api/auth/me        -> who is signed in (works in dev mode too)
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Query
from fastapi.responses import RedirectResponse, Response
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import Principal, any_staff, parse_roles, principal_for
from app.core.session import (
    LOGIN_COOKIE,
    LOGIN_COOKIE_PATH,
    LOGIN_MINUTES,
    SESSION_COOKIE,
    issue_login_state,
    issue_session,
    read_login_state,
)
from app.modules.audit.service import Action, record
from app.modules.auth.entra import EntraClient, get_entra_client
from app.modules.directory.models import Employee

router = APIRouter(prefix="/api/auth", tags=["auth"])

Cfg = Annotated[Settings, Depends(get_settings)]
Entra = Annotated[EntraClient, Depends(get_entra_client)]
Now = Annotated[datetime, Depends(get_now)]


class MeOut(BaseModel):
    userId: str
    name: str
    roles: list[str]
    primaryRole: str
    allLocations: bool
    locationIds: list[str]


def _require_entra(settings: Settings) -> None:
    if settings.auth_mode != "entra":
        raise ApiError(404, "NOT_FOUND", "Microsoft sign-in is not enabled on this server.")


def _safe_next(path: str | None) -> str:
    # Only same-app relative paths, so the login can't be used as an open redirect.
    if not path or not path.startswith("/") or path.startswith("//") or "\\" in path:
        return "/"
    return path[:300]


def _cookie_kwargs(settings: Settings) -> dict:
    return {"httponly": True, "secure": settings.secure_cookies, "samesite": "lax"}


@router.get("/login")
def login(settings: Cfg, entra: Entra,
          next: Annotated[str | None, Query(max_length=300)] = None,  # noqa: A002 - query name
          login_hint: Annotated[str | None, Query(alias="loginHint", max_length=320)] = None):
    _require_entra(settings)
    req = entra.authorization_request(login_hint=login_hint)
    resp = RedirectResponse(req.url, status_code=302)
    resp.set_cookie(LOGIN_COOKIE, issue_login_state(settings, state=req.state, nonce=req.nonce,
                                                    verifier=req.code_verifier, next_path=_safe_next(next)),
                    max_age=LOGIN_MINUTES * 60, path=LOGIN_COOKIE_PATH, **_cookie_kwargs(settings))
    return resp


def _sign_in_error(code: str, message: str, status: int = 401) -> ApiError:
    return ApiError(status, code, message)


@router.get("/callback")
def callback(settings: Cfg, entra: Entra, now: Now, db: Annotated[Session, Depends(get_db)],
             code: Annotated[str | None, Query(max_length=4096)] = None,
             state: Annotated[str | None, Query(max_length=200)] = None,
             error: Annotated[str | None, Query(max_length=100)] = None,
             login_cookie: Annotated[str | None, Cookie(alias=LOGIN_COOKIE)] = None):
    _require_entra(settings)
    if error:
        raise _sign_in_error("SIGN_IN_CANCELLED", "Microsoft sign-in was cancelled or refused.")
    pending = read_login_state(settings, login_cookie) if login_cookie else None
    if not pending or not state or state != pending["state"] or not code:
        raise _sign_in_error("SIGN_IN_EXPIRED", "This sign-in link has expired. Please sign in again.")

    claims = entra.validate_id_token(entra.exchange_code(code, pending["cv"]), pending["nonce"])

    roles = set(parse_roles(claims.get("roles")))
    roles |= parse_roles(settings.entra_default_roles.split(","))
    if not roles:
        raise _sign_in_error("NO_ROLE", "Your account has no VAMS role yet. Please contact the VAMS admin.", 403)

    email = (claims.get("email") or claims.get("preferred_username") or "").strip().lower() or None
    # Hosts are matched to the employee directory by email, so visits name them by employee id.
    employee = None
    if email:
        # Prefer the M365-synced row if a hand-made row shares the email.
        employee = db.scalar(select(Employee).where(func.lower(Employee.email) == email, Employee.active.is_(True))
                             .order_by((Employee.source == "m365").desc(), Employee.id).limit(1))
    user_id = employee.id if employee else claims["oid"]
    name = claims.get("name") or (employee.name if employee else email) or user_id
    role_names = sorted(r.value for r in roles)

    actor = principal_for(user_id, name, frozenset(roles))
    record(db, actor=actor, action=Action.STAFF_SIGNED_IN, entity_type="staff", entity_id=actor.user_id,
           at=now, source="ENTRA", data={"roles": role_names, "employeeMatched": employee is not None})
    db.commit()

    token, max_age = issue_session(settings, user_id=actor.user_id, name=actor.name, email=email,
                                   roles=role_names, oid=claims["oid"])
    resp = RedirectResponse(settings.frontend_base_url.rstrip("/") + _safe_next(pending.get("next")), 302)
    resp.set_cookie(SESSION_COOKIE, token, max_age=max_age, path="/", **_cookie_kwargs(settings))
    resp.delete_cookie(LOGIN_COOKIE, path=LOGIN_COOKIE_PATH, **_cookie_kwargs(settings))
    return resp


@router.post("/logout", status_code=204)
def logout(settings: Cfg):
    resp = Response(status_code=204)
    resp.delete_cookie(SESSION_COOKIE, path="/", **_cookie_kwargs(settings))
    return resp


@router.get("/me", response_model=MeOut)
def me(principal: Annotated[Principal, Depends(any_staff)]):
    return MeOut(userId=principal.user_id, name=principal.name, roles=sorted(r.value for r in principal.roles),
                 primaryRole=principal.primary_role, allLocations=principal.location_ids is None,
                 locationIds=sorted(principal.location_ids or ()))



