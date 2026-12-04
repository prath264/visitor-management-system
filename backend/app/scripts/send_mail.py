"""Retries mail that failed to send, then sends anything still queued.

Usage:  uv run python -m app.scripts.send_mail [--retry-failed]
Respects VAMS_MAIL_MODE: in dev and test it only logs, it never sends.
"""

import sys

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import get_settings
from app.core.db import get_engine
from app.modules.notifications.models import MailOutbox, MailStatus
from app.modules.notifications.service import dispatch, queued_ids

MAX_ATTEMPTS = 5


def main() -> None:
    settings = get_settings()
    settings.validate_for_environment()
    with Session(get_engine(), expire_on_commit=False) as db:
        if "--retry-failed" in sys.argv:
            db.execute(update(MailOutbox).where(MailOutbox.status == MailStatus.FAILED,
                                                MailOutbox.attempts < MAX_ATTEMPTS)
                       .values(status=MailStatus.QUEUED))
            db.commit()
        ids = queued_ids(db)
        dispatch(db, settings, get_now(), ids)
    print(f"Processed {len(ids)} queued email(s) in mail mode '{settings.effective_mail_mode}'.")


if __name__ == "__main__":
    main()
