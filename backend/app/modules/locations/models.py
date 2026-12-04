from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Location(Base):
    """An Acme site (office, station, depot...). Its rules live in LocationPolicy, one row per version."""

    __tablename__ = "location"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    location_type: Mapped[str] = mapped_column(String(32), default="office")
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class LocationPolicy(Base):
    """One version of a location's policy (doc 24.12/25.12, Prath decision D2: policy is versioned).

    Rows are never edited or deleted: a change closes the current row (effective_to) and adds the next
    version. Each visit stores the version it was checked against (visit.policy_version_id).
    The database enforces this with a trigger (migration 0001).
    """

    __tablename__ = "location_policy"
    __table_args__ = (
        UniqueConstraint("location_id", "version", name="uq_location_policy_location_version"),
        # At most one current version per location.
        Index("uq_location_policy_current", "location_id", unique=True,
              postgresql_where=text("effective_to IS NULL")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    location_id: Mapped[str] = mapped_column(ForeignKey("location.id"))
    version: Mapped[int] = mapped_column(Integer)
    rules: Mapped[dict] = mapped_column(JSONB)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    effective_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_by: Mapped[str] = mapped_column(String(64))
    change_reason: Mapped[str | None] = mapped_column(Text)
