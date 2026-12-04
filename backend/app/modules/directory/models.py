from datetime import datetime

from sqlalchemy import Boolean, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Employee(Base):
    """Acme staff who can host visitors. Synced from Microsoft 365 (source "m365", id = Entra object id);
    dev seeds and hand-made rows use source "manual" and are never touched by the sync."""

    __tablename__ = "employee"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    department: Mapped[str] = mapped_column(String(200), default="")
    email: Mapped[str | None] = mapped_column(String(320))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    source: Mapped[str] = mapped_column(String(16), default="manual", server_default="manual")
    synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
