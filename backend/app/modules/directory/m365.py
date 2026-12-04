"""Read-only Microsoft Graph client for the host directory sync.

Uses the app registration's client credentials (the same tenant, client id and secret as staff sign-in) and
needs the User.Read.All *application* permission with admin consent. It only reads users: it never sends
mail and asks for no mail permission. Secrets and tokens are never logged.
"""

from collections.abc import Iterator
from urllib.parse import urlsplit, urlunsplit

import httpx

from app.core.config import Settings
from app.core.errors import ApiError

GRAPH_SCOPE = "https://graph.microsoft.com/.default"
USER_FIELDS = "id,displayName,department,mail,userPrincipalName,accountEnabled,userType"
MAX_PAGES = 500  # 999 users a page; a guard against a paging loop, not a real limit


def not_configured() -> ApiError:
    return ApiError(501, "DIRECTORY_SYNC_NOT_CONFIGURED",
                    "Microsoft 365 is not configured on this server (tenant id, client id and secret).")


def _graph_error(code: str, message: str, status: int | None = None) -> ApiError:
    return ApiError(502, code, message, {"status": status} if status else None)


class GraphClient:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        s = settings
        if not (s.entra_tenant_id and s.entra_client_id and s.entra_client_secret.get_secret_value()):
            raise not_configured()
        self.settings = settings
        self.base = s.graph_base_url.rstrip("/")
        self._http = httpx.Client(transport=transport, timeout=max(s.entra_http_timeout_seconds, 30.0))

    def _token(self) -> str:
        s = self.settings
        url = f"{s.entra_authority.rstrip('/')}/{s.entra_tenant_id}/oauth2/v2.0/token"
        form = {"client_id": s.entra_client_id, "client_secret": s.entra_client_secret.get_secret_value(),
                "grant_type": "client_credentials", "scope": GRAPH_SCOPE}
        try:
            r = self._http.post(url, data=form)
        except httpx.HTTPError as exc:
            raise _graph_error("GRAPH_UNREACHABLE", "Microsoft 365 is not reachable from the server.") from exc
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        if r.status_code != 200 or not body.get("access_token"):
            raise _graph_error("GRAPH_TOKEN_FAILED", "Microsoft 365 refused the app's credentials.", r.status_code)
        return body["access_token"]

    def _same_host(self, link: str) -> str:
        """Graph's nextLink names graph.microsoft.com; send the token only there or to the configured base."""
        u, base = urlsplit(link), urlsplit(self.base)
        if u.scheme != "https" and u.netloc != base.netloc:
            raise _graph_error("GRAPH_BAD_PAGE", "Microsoft 365 returned an unexpected page link.")
        if u.netloc not in (base.netloc, "graph.microsoft.com"):
            raise _graph_error("GRAPH_BAD_PAGE", "Microsoft 365 returned an unexpected page link.")
        return urlunsplit((base.scheme, base.netloc, u.path, u.query, ""))

    def users(self) -> Iterator[dict]:
        headers = {"Authorization": f"Bearer {self._token()}"}
        url: str | None = f"{self.base}/users?$select={USER_FIELDS}&$top=999"
        for _ in range(MAX_PAGES):
            if url is None:
                return
            try:
                r = self._http.get(url, headers=headers)
            except httpx.HTTPError as exc:
                raise _graph_error("GRAPH_UNREACHABLE", "Microsoft 365 is not reachable from the server.") from exc
            if r.status_code in (401, 403):
                raise _graph_error(
                    "GRAPH_FORBIDDEN",
                    "The app cannot read the staff list. Grant it the Microsoft Graph application permission "
                    "User.Read.All with admin consent.", r.status_code)
            if r.status_code != 200:
                raise _graph_error("GRAPH_FAILED", "Microsoft 365 did not return the staff list.", r.status_code)
            body = r.json()
            yield from body.get("value", [])
            nxt = body.get("@odata.nextLink")
            url = self._same_host(nxt) if nxt else None
        raise _graph_error("GRAPH_BAD_PAGE", "Microsoft 365 returned too many pages.")
