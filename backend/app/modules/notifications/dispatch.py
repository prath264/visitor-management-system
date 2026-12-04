"""Runs the mail dispatcher after a request has committed its change.

off / log are instant, so they run inside the request. send talks to Microsoft Graph, so it runs after the
response in a fresh database session; a failure leaves the outbox row FAILED for `python -m app.scripts.send_mail`.
"""

from datetime import datetime

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.db import get_engine
from app.modules.notifications.service import dispatch


def _dispatch_new_session(settings: Settings, now: datetime, ids: list[int]) -> None:
    with Session(get_engine(), expire_on_commit=False) as db:
        dispatch(db, settings, now, ids)


def dispatch_after_commit(db: Session, settings: Settings, now: datetime, ids: list[int],
                          background: BackgroundTasks) -> None:
    if not ids:
        return
    if settings.effective_mail_mode == "send":
        background.add_task(_dispatch_new_session, settings, now, ids)
    else:
        dispatch(db, settings, now, ids)
