from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import get_principal
from app.core.session import SESSION_COOKIE
from app.modules.notifications.dispatch import dispatch_after_commit
from app.modules.visits import host_actions
from app.modules.visits.host_actions import DecideIn, DecideOut, PreviewOut, TokenIn

router = APIRouter(prefix="/api/host-actions", tags=["host email actions"])

Db = Annotated[Session, Depends(get_db)]
Cfg = Annotated[Settings, Depends(get_settings)]
Now = Annotated[datetime, Depends(get_now)]


def _session_user(request: Request, settings: Settings) -> str | None:
    """The staff member signed in on this browser, if any. Not required: the link itself is the credential."""
    if not request.cookies.get(SESSION_COOKIE) and not request.headers.get("x-dev-user-id"):
        return None
    try:
        p = get_principal(settings, request.headers.get("x-dev-user-id"), request.headers.get("x-dev-user-name"),
                          request.headers.get("x-dev-roles"), request.headers.get("x-dev-locations"),
                          request.cookies.get(SESSION_COOKIE))
    except ApiError:
        return None  # an expired or foreign session is ignored, not trusted
    return p.user_id


# POST, not GET: mail scanners that prefetch links can never preview or decide a visit.
@router.post("/preview", response_model=PreviewOut, response_model_by_alias=True)
def preview(body: TokenIn, request: Request, db: Db, cfg: Cfg, now: Now):
    return host_actions.preview(db, body.token, now, _session_user(request, cfg))


@router.post("/decide", response_model=DecideOut, response_model_by_alias=True)
def decide(body: DecideIn, request: Request, background: BackgroundTasks, db: Db, cfg: Cfg, now: Now):
    out, mail_ids = host_actions.decide(db, cfg, body, now, _session_user(request, cfg))
    dispatch_after_commit(db, cfg, now, mail_ids, background)
    return out
