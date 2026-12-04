from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import not_found
from app.modules.locations.models import Location
from app.modules.locations.policy import LocationPolicy, parse_policy
from app.modules.locations.service import current_policy
from app.modules.visits.schemas import Camel

router = APIRouter(prefix="/api/locations", tags=["locations"])


class LocationOut(Camel):
    id: str
    name: str


@router.get("", response_model=list[LocationOut])
def list_locations(db: Annotated[Session, Depends(get_db)]):
    """Public: the visitor form needs it before sign-in. Names only, no policy internals."""
    rows = db.scalars(select(Location).where(Location.active.is_(True)).order_by(Location.name)).all()
    return [LocationOut(id=r.id, name=r.name) for r in rows]


@router.get("/{location_id}/policy", response_model=LocationPolicy, response_model_by_alias=True)
def get_policy(location_id: str, db: Annotated[Session, Depends(get_db)]):
    loc = db.get(Location, location_id)
    row = current_policy(db, location_id) if loc is not None else None
    if loc is None or not loc.active or row is None:
        raise not_found("This location is not available.")
    return parse_policy(row.rules)
