"""Visitor photo storage. Dev writes to a local folder; production will use MinIO (same interface)."""

import secrets
from pathlib import Path

from fastapi import UploadFile

from app.core.config import Settings
from app.core.errors import ApiError

_SIGNATURES = {b"\xff\xd8\xff": "jpg", b"\x89PNG\r\n\x1a\n": "png"}


def _kind(data: bytes) -> str | None:
    for sig, ext in _SIGNATURES.items():
        if data.startswith(sig):
            return ext
    return None


def save_photo(settings: Settings, data: bytes) -> str:
    if not data:
        raise ApiError(400, "BAD_PHOTO", "The photo could not be read. Please retake it.")
    if len(data) > settings.max_photo_bytes:
        raise ApiError(413, "PHOTO_TOO_LARGE", "The photo is too large. Please retake it.")
    ext = _kind(data)
    if ext is None:
        raise ApiError(400, "BAD_PHOTO", "The photo must be a JPEG or PNG image.")
    key = f"visitor-photos/{secrets.token_hex(16)}.{ext}"
    path = Path(settings.photo_dir) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def save_upload(settings: Settings, upload: UploadFile) -> str:
    """Reads at most one byte past the limit (so an oversized photo is refused, not read whole), then saves it.
    Blocking: call it from a plain `def` route, which FastAPI runs in the threadpool."""
    return save_photo(settings, upload.file.read(settings.max_photo_bytes + 1))


def photo_exists(settings: Settings, key: str) -> bool:
    if not key.startswith("visitor-photos/") or ".." in key:
        return False
    return (Path(settings.photo_dir) / key).is_file()
