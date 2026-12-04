"""Email bodies. Every value from a visit is HTML-escaped. No OTP, pass token or secret ever goes in a mail
except the host's own single-use Approve / Reject link."""

from dataclasses import dataclass
from html import escape

from app.modules.visits.models import Visit

BRAND = "#059db2"


@dataclass(frozen=True)
class Rendered:
    subject: str
    html: str
    text: str


def mask_mobile(mobile: str | None) -> str:
    if not mobile or len(mobile) < 6:
        return mobile or ""
    return mobile[:2] + "X" * (len(mobile) - 4) + mobile[-2:]


def _when(v: Visit) -> str:
    return f"{v.visit_date.strftime('%a %d %b %Y')}, {v.start_time.strftime('%H:%M')} to {v.end_time.strftime('%H:%M')}"


def _where(v: Visit) -> str:
    return ", ".join(x for x in (v.location.name, v.building, v.gate) if x)


def _visit_type(v: Visit) -> str:
    return {"NORMAL": "Normal Visitor"}.get(v.visit_type, v.visit_type.replace("_", " ").title())


def _rows(rows: list[tuple[str, str | None]]) -> tuple[str, str]:
    html = "".join(
        f'<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top">{escape(k)}</td>'
        f'<td style="padding:4px 0;font-weight:600">{escape(val)}</td></tr>'
        for k, val in rows if val)
    text = "\n".join(f"{k}: {val}" for k, val in rows if val)
    return f'<table style="border-collapse:collapse;font-size:14px">{html}</table>', text


def _page(title: str, inner: str) -> str:
    return (
        '<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;'
        'font-family:Segoe UI,Arial,sans-serif;color:#1d2b36">'
        '<div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;padding:24px">'
        f'<h2 style="margin:0 0 16px;color:{BRAND}">{escape(title)}</h2>{inner}'
        '<p style="margin-top:24px;font-size:12px;color:#777">Acme Visitor and Access Management System. '
        'This is an automated message.</p></div></body></html>')


def _button(label: str, url: str, color: str) -> str:
    return (f'<a href="{escape(url, quote=True)}" style="display:inline-block;padding:12px 28px;margin-right:12px;'
            f'border-radius:8px;background:{color};color:#fff;font-weight:700;text-decoration:none">'
            f'{escape(label)}</a>')


def visit_rows(v: Visit) -> list[tuple[str, str | None]]:
    return [
        ("Request ID", v.id),
        ("Visitor", v.visitor_name),
        ("Company", v.visitor_company),
        ("Mobile", mask_mobile(v.visitor_mobile)),
        ("Visitor type", _visit_type(v)),
        ("Date and time", _when(v)),
        ("Location", _where(v)),
        ("Purpose", v.purpose),
        ("Remarks", v.remarks),
        # Goods / material details go here once the Visitor With Goods and Contractor flows exist.
    ]


def host_approval_request(v: Visit, approve_url: str, reject_url: str, expires_text: str) -> Rendered:
    table, text_rows = _rows(visit_rows(v))
    inner = (
        f"<p>Dear {escape(v.host.name)},</p>"
        f"<p><b>{escape(v.visitor_name)}</b> has asked to visit you. Please approve or reject this request.</p>"
        f"{table}<p style='margin:24px 0'>{_button('Approve', approve_url, '#1f8a4c')}"
        f"{_button('Reject', reject_url, '#c0392b')}</p>"
        f"<p style='font-size:13px;color:#555'>The buttons open VAMS, where you confirm your decision. "
        f"They work once and expire {escape(expires_text)}. Please don't forward this email: "
        "anyone with these links can decide this request.</p>")
    text = (f"Dear {v.host.name},\n\n{v.visitor_name} has asked to visit you.\n\n{text_rows}\n\n"
            f"Approve: {approve_url}\nReject: {reject_url}\n\n"
            f"These links work once and expire {expires_text}. Please don't forward this email.")
    return Rendered(f"Visitor approval needed: {v.visitor_name} on {v.visit_date.strftime('%d %b %Y')} ({v.id})",
                    _page("Visitor approval request", inner), text)


def host_decision_confirmation(v: Visit, decision: str) -> Rendered:
    word = "approved" if decision == "APPROVE" else "rejected"
    table, text_rows = _rows(visit_rows(v) + [("Status now", v.status.replace("_", " ").title())])
    inner = (f"<p>Dear {escape(v.host.name)},</p><p>VAMS has recorded that you <b>{word}</b> this visit.</p>"
             f"{table}<p style='font-size:13px;color:#555'>If you did not do this, contact the VAMS admin.</p>")
    text = (f"Dear {v.host.name},\n\nVAMS has recorded that you {word} this visit.\n\n{text_rows}\n\n"
            "If you did not do this, contact the VAMS admin.")
    return Rendered(f"You {word} the visit {v.id}", _page(f"Visit {word}", inner), text)


def visitor_request_submitted(v: Visit) -> Rendered:
    rows = [("Request ID", v.id), ("Host", v.host.name), ("Date and time", _when(v)), ("Location", _where(v)),
            ("Purpose", v.purpose), ("Status", "Waiting for your host to approve")]
    table, text_rows = _rows(rows)
    inner = (f"<p>Dear {escape(v.visitor_name)},</p><p>We have received your visit request. "
             "You will get another email when your host decides.</p>"
             f"{table}<p style='font-size:13px;color:#555'>Keep your Request ID. Acme will never ask you "
             "for an OTP by email or phone.</p>")
    text = (f"Dear {v.visitor_name},\n\nWe have received your visit request.\n\n{text_rows}\n\n"
            "Acme will never ask you for an OTP by email or phone.")
    return Rendered(f"Visit request received: {v.id}", _page("Visit request received", inner), text)
