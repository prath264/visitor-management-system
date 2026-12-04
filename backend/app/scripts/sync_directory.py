"""Sync the host directory from Microsoft 365 (read-only Graph call; sends nothing).

    uv run python -m app.scripts.sync_directory           (reads backend/.env like the API does)
    uv run python -m app.scripts.sync_directory --force   (skip the mass-deactivation safety stop)

Needs the app registration's Microsoft Graph *application* permission User.Read.All with admin consent.
Prints counts only, never names, ids or secrets. Run it on a schedule (e.g. a Kubernetes CronJob) later.
"""

import sys

from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import get_settings
from app.core.db import get_engine
from app.core.errors import ApiError
from app.modules.directory.m365 import GraphClient
from app.modules.directory.service import sync_directory


def main(argv: list[str]) -> int:
    settings = get_settings()
    try:
        graph = GraphClient(settings)
        with Session(get_engine()) as db, db.begin():
            res = sync_directory(db, settings, graph.users(), now=get_now(), force="--force" in argv)
    except ApiError as err:
        print(f"FAIL {err.code}: {err.message}" + (f" {err.details}" if err.details else ""))
        return 1
    print("OK   " + ", ".join(f"{k} {v}" for k, v in res.as_dict().items()))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
