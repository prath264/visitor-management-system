import re
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Header, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import get_now
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import Principal, Role, get_principal, require_roles
from app.core.session import SESSION_COOKIE
from app.modules.directory.m365 import GraphClient
from app.modules.directory.models import Employee
from app.modules.directory.service import sync_directory
from app.modules.visitor import tokens as visitor_tokens
from app.modules.visits.schemas import Camel, HostOut

router = APIRouter(prefix="/api/hosts", tags=["directory"])

# Dev/test only: the frontend's mock OTP issues "mock.<mobile>". Accepted until every visitor page uses the real
# OTP API (frontend branch code). Staging and prod accept only a real visitor token.
MOCK_VISITOR_TOKEN = re.compile(r"^mock\.[6-9]\d{9}$")
admin_router = APIRouter(prefix="/api/admin/directory", tags=["directory"])

def host_searcher(
    settings: Annotated[Settings, Depends(get_settings)],
    x_visitor_token: Annotated[str | None, Header()] = None,
    x_dev_user_id: Annotated[str | None, Header()] = None,
    x_dev_user_name: Annotated[str | None, Header()] = None,
    x_dev_roles: Annotated[str | None, Header()] = None,
    x_dev_locations: Annotated[str | None, Header()] = None,
    vams_session: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> str:
    """Signed-in staff, or a visitor who has verified their mobile by OTP (visitor plan Q5)."""
    if x_visitor_token and visitor_tokens.read(settings, x_visitor_token):
        return "visitor"
    if x_visitor_token and settings.app_env in ("dev", "test") and MOCK_VISITOR_TOKEN.match(x_visitor_token):
        return "visitor"
    principal = get_principal(settings, x_dev_user_id, x_dev_user_name, x_dev_roles, x_dev_locations,
                              vams_session)
    if not principal.roles:
        raise ApiError(403, "FORBIDDEN", "You do not have access to this action.")
    return "staff"


@router.get("/search", response_model=list[HostOut])
def search_hosts(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[str, Depends(host_searcher)],
    q: Annotated[str, Query(max_length=80)] = "",
):
    """Active staff whose name contains every typed word, in any order ("nair priya" finds Priya Nair).
    Returns name and department only, and only for 3+ characters (visitor plan Q5)."""
    term = " ".join(q.split())
    if len(term) < 3:
        return []
    stmt = select(Employee).where(Employee.active.is_(True))
    for word in term.split(" ")[:5]:
        escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        stmt = stmt.where(Employee.name.ilike(f"%{escaped}%"))
    rows = db.scalars(stmt.order_by(Employee.name, Employee.id).limit(8)).all()
    return [HostOut(id=e.id, name=e.name, department=e.department) for e in rows]


class SyncOut(Camel):
    seen: int
    added: int
    updated: int
    reactivated: int
    deactivated: int
    skipped: int
    active: int


def get_graph_client(settings: Annotated[Settings, Depends(get_settings)]) -> GraphClient:
    return GraphClient(settings)


@admin_router.post("/sync", response_model=SyncOut)
def sync_from_m365(
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    now: Annotated[datetime, Depends(get_now)],
    admin: Annotated[Principal, Depends(require_roles(Role.ADMIN))],
    graph: Annotated[GraphClient, Depends(get_graph_client)],
    force: bool = False,
):
    """Admin only. Reads the staff list from Microsoft 365 (read-only) and updates the host directory."""
    res = sync_directory(db, settings, graph.users(), now=now, actor=admin, force=force)
    db.commit()
    return SyncOut(**res.as_dict())
