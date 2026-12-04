from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class VisitorOtp(Base):
    """The current OTP for one mobile number. Only an HMAC of the code is stored, never the code."""

    __tablename__ = "visitor_otp"

    mobile: Mapped[str] = mapped_column(String(10), primary_key=True)
    code_hash: Mapped[str | None] = mapped_column(String(64))  # None once used
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Rate limit: sends counted since window_started_at (first send + resends).
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    sends: Mapped[int] = mapped_column(Integer, default=0)
    wrong_attempts: Mapped[int] = mapped_column(Integer, default=0)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
