"""Host directory sync from Microsoft 365 into the employee table.

Synced rows use the Entra object id as employee id and source "m365". Rows with any other source (dev seeds,
hand-made rows) are never changed. Staff who leave or are disabled in M365 are marked inactive, never deleted,
because past visits and audit records point at them.
"""

from collections.abc import Iterable
from dataclasses import asdict, dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import Principal, Role
from app.modules.audit.service import Action, record
from app.modules.directory.models import Employee

SOURCE = "m365"
SYSTEM_ACTOR = Principal(user_id="system:directory-sync", name="Directory sync", roles=frozenset({Role.ADMIN}),
                         location_ids=None)


@dataclass
class SyncResult:
    seen: int = 0
    added: int = 0
    updated: int = 0
    reactivated: int = 0
    deactivated: int = 0
    skipped: int = 0
    active: int = 0

    def as_dict(self) -> dict:
        return asdict(self)


def _person(u: dict) -> dict | None:
    """Graph user -> employee fields, or None for guests, unnamed accounts and malformed rows."""
    oid, name = str(u.get("id") or "").strip(), str(u.get("displayName") or "").strip()
    if not oid or len(oid) > 36 or not name:
        return None
    if (u.get("userType") or "Member") != "Member":
        return None
    email = str(u.get("mail") or u.get("userPrincipalName") or "").strip().lower()[:320] or None
    return {"name": name[:200], "department": str(u.get("department") or "").strip()[:200], "email": email,
            "active": u.get("accountEnabled") is True}


def sync_directory(db: Session, settings: Settings, users: Iterable[dict], *, now: datetime,
                   actor: Principal = SYSTEM_ACTOR, force: bool = False) -> SyncResult:
    res = SyncResult()
    incoming: dict[str, dict] = {}
    for u in users:
        res.seen += 1
        p = _person(u)
        if p is None:
            res.skipped += 1
            continue
        incoming[str(u["id"]).strip()] = p

    if not any(p["active"] for p in incoming.values()):
        raise ApiError(502, "DIRECTORY_EMPTY",
                       "Microsoft 365 returned no active staff, so the host list was left unchanged.")

    existing = {e.id: e for e in db.scalars(select(Employee).where(Employee.source == SOURCE))}
    currently_active = sum(1 for e in existing.values() if e.active)
    losing = sum(1 for oid, e in existing.items()
                 if e.active and not (incoming.get(oid) or {}).get("active", False))
    limit = settings.directory_max_deactivate_ratio * currently_active
    if not force and currently_active and losing > limit:
        raise ApiError(409, "DIRECTORY_SYNC_GUARD",
                       f"This sync would deactivate {losing} of {currently_active} hosts, more than the safety "
                       "limit. Check Microsoft 365, then run it again with force if this is expected.",
                       {"wouldDeactivate": losing, "active": currently_active})

    for oid, p in incoming.items():
        e = existing.get(oid)
        if e is None:
            db.add(Employee(id=oid, source=SOURCE, synced_at=now, **p))
            res.added += 1
            continue
        if e.active is False and p["active"]:
            res.reactivated += 1
        elif e.active and not p["active"]:
            res.deactivated += 1
        elif (e.name, e.department, e.email) != (p["name"], p["department"], p["email"]):
            res.updated += 1
        e.name, e.department, e.email, e.active, e.synced_at = (p["name"], p["department"], p["email"],
                                                                 p["active"], now)
    for oid, e in existing.items():
        if oid not in incoming and e.active:
            e.active, e.synced_at = False, now
            res.deactivated += 1
    res.active = sum(1 for p in incoming.values() if p["active"])

    record(db, actor=actor, action=Action.DIRECTORY_SYNCED, entity_type="directory", entity_id=SOURCE, at=now,
           source="M365_SYNC", data={**res.as_dict(), "forced": force})
    return res
