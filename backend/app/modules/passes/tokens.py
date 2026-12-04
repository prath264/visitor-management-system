"""Static signed QR pass token (rotating tokens come later).

Format: VAMS1.<request id>.<pass id>.<signature>. The QR carries no personal details (doc 24.14).
The backend always re-checks the visit in the database: a valid signature alone never grants entry.
"""

import base64
import hashlib
import hmac
import secrets

PREFIX = "VAMS1"


def new_pass_id() -> str:
    return "P" + secrets.token_hex(10).upper()


def _sign(secret: str, visit_id: str, pass_id: str) -> str:
    mac = hmac.new(secret.encode(), f"{PREFIX}.{visit_id}.{pass_id}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(mac[:18]).decode().rstrip("=")


def make_token(secret: str, visit_id: str, pass_id: str) -> str:
    return f"{PREFIX}.{visit_id}.{pass_id}.{_sign(secret, visit_id, pass_id)}"


def parse_token(secret: str, token: str) -> tuple[str, str] | None:
    """Returns (visit_id, pass_id) when the signature is valid, else None."""
    parts = token.strip().split(".")
    if len(parts) != 4 or parts[0] != PREFIX:
        return None
    _, visit_id, pass_id, sig = parts
    if not hmac.compare_digest(sig, _sign(secret, visit_id, pass_id)):
        return None
    return visit_id, pass_id
