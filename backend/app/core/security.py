"""Staff identity and role checks (RBAC is enforced here, never in the browser).

Production sign-in is Microsoft Entra ID SSO (AUTH_MODE=entra): app/modules/auth runs the OIDC flow and
sets the session cookie read here. AUTH_MODE=dev (dev/test only, explicit opt-in) instead reads
the X-Dev-User-Id / X-Dev-User-Name / X-Dev-Roles / X-Dev-Locations headers.

Staff are scoped to their assigned locations (master doc 24.10, 25.10: "Assigned Location / Gate",
"permissions limited to assigned role/location"). Admin is the only role that spans every location.
Startup refuses dev mode in staging and prod (Settings.validate_for_environment).
"""

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Annotated

from fastapi import Cookie, Depends, Header

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.core.session import SESSION_COOKIE, read_session


class Role(StrEnum):
    RECEPTION = "reception"
    SECURITY = "security"
    HOST = "host"
    ADMIN = "admin"
    EMERGENCY = "emergency"


@dataclass(frozen=True)
class Principal:
    user_id: str
    name: str
    roles: frozenset[Role] = field(default_factory=frozenset)
    # Locations this person may act on. None means every location (admin only); empty means none.
    location_ids: frozenset[str] | None = field(default_factory=frozenset)
    # "visitor" for a visitor signed in with a mobile OTP: never any staff role or location.
    kind: str = "staff"

    def can_access(self, location_id: str | None) -> bool:
        return self.location_ids is None or (location_id is not None and location_id in self.location_ids)

    @property
    def primary_role(self) -> str:
        if self.kind == "visitor":
            return "visitor"
        for r in (Role.ADMIN, Role.SECURITY, Role.RECEPTION, Role.HOST, Role.EMERGENCY):
            if r in self.roles:
                return r.value
        return "unknown"


def _unauthenticated() -> ApiError:
    return ApiError(401, "UNAUTHENTICATED", "Please sign in again.")


def get_principal(
    settings: Annotated[Settings, Depends(get_settings)],
    x_dev_user_id: Annotated[str | None, Header()] = None,
    x_dev_user_name: Annotated[str | None, Header()] = None,
    x_dev_roles: Annotated[str | None, Header()] = None,
    x_dev_locations: Annotated[str | None, Header()] = None,
    vams_session: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> Principal:
    if settings.auth_mode == "entra":
        return _entra_principal(settings, vams_session)
    if settings.app_env not in ("dev", "test"):
        raise ApiError(501, "AUTH_NOT_CONFIGURED", "Staff sign-in is not configured on this server.")
    if not x_dev_user_id or not x_dev_roles:
        raise _unauthenticated()
    roles = set()
    for raw in x_dev_roles.split(","):
        try:
            roles.add(Role(raw.strip().lower()))
        except ValueError:
            continue
    if Role.ADMIN in roles:
        locations = None
    else:
        locations = frozenset(x.strip()[:32] for x in (x_dev_locations or "").split(",") if x.strip())
    return Principal(user_id=x_dev_user_id.strip()[:64], name=(x_dev_user_name or x_dev_user_id)[:120],
                     roles=frozenset(roles), location_ids=locations)


def parse_roles(values) -> frozenset[Role]:
    """Entra app role values ("Reception", "VAMS.Reception", ...) to VAMS roles; unknown values are ignored."""
    roles = set()
    for raw in values or ():
        name = str(raw).strip().lower().removeprefix("vams.")
        try:
            roles.add(Role(name))
        except ValueError:
            continue
    return frozenset(roles)


def principal_for(user_id: str, name: str, roles: frozenset[Role]) -> Principal:
    # Location assignments for Entra users are not stored anywhere yet, so only admin (all sites) can act on
    # location-scoped records; everyone else gets no locations until assignments exist (fail closed).
    locations = None if Role.ADMIN in roles else frozenset()
    return Principal(user_id=user_id[:64], name=name[:120], roles=roles, location_ids=locations)


def _entra_principal(settings: Settings, token: str | None) -> Principal:
    claims = read_session(settings, token) if token else None
    if not claims:
        raise _unauthenticated()
    return principal_for(claims["sub"], claims.get("name") or claims["sub"], parse_roles(claims.get("roles")))


def location_forbidden() -> ApiError:
    return ApiError(403, "LOCATION_FORBIDDEN", "You are not assigned to this location.")


def require_roles(*allowed: Role):
    def checker(principal: Annotated[Principal, Depends(get_principal)]) -> Principal:
        if not principal.roles.intersection(allowed):
            raise ApiError(403, "FORBIDDEN", "You do not have access to this action.")
        return principal

    return checker


# Reception desk actions. Security officers can do the same at the gate desk; admin can act anywhere.
reception_staff = require_roles(Role.RECEPTION, Role.SECURITY, Role.ADMIN)
# The security approval step (Lord finding #4).
security_officer = require_roles(Role.SECURITY)
any_staff = require_roles(*Role)
