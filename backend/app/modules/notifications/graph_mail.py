"""Sends mail through Microsoft Graph (POST /users/{sender}/sendMail) with the app's client credentials.

Needs the Mail.Send *application* permission with admin consent, ideally limited to the sender mailbox with
an Exchange application access policy. Only used when VAMS_MAIL_MODE=send (refused in dev and test).
Tokens, secrets and mail bodies are never logged.
"""

from urllib.parse import quote

import httpx

from app.core.config import Settings
from app.modules.directory.m365 import GraphClient, _graph_error


class GraphMailer(GraphClient):
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        super().__init__(settings, transport)
        if not settings.mail_sender:
            raise _graph_error("MAIL_NOT_CONFIGURED", "No sender mailbox is configured.")
        self.sender = settings.mail_sender

    def send(self, *, to: str, subject: str, html: str) -> None:
        payload = {"message": {"subject": subject, "body": {"contentType": "HTML", "content": html},
                               "toRecipients": [{"emailAddress": {"address": to}}]},
                   "saveToSentItems": False}
        url = f"{self.base}/users/{quote(self.sender, safe='@')}/sendMail"
        try:
            r = self._http.post(url, json=payload, headers={"Authorization": f"Bearer {self._token()}"})
        except httpx.HTTPError as exc:
            raise _graph_error("GRAPH_UNREACHABLE", "Microsoft 365 is not reachable from the server.") from exc
        if r.status_code != 202:
            raise _graph_error("MAIL_SEND_FAILED", "Microsoft 365 did not accept the email.", r.status_code)
