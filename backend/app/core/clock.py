"""The current time, as a dependency so tests can freeze it."""

from datetime import datetime
from zoneinfo import ZoneInfo

from app.core.config import get_settings


def local_tz() -> ZoneInfo:
    return ZoneInfo(get_settings().timezone)


def get_now() -> datetime:
    """Timezone-aware current time in the site timezone (Asia/Kolkata by default)."""
    return datetime.now(local_tz())
