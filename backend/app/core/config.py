"""Application settings, read from environment variables (prefix VAMS_).

Secrets never have working defaults outside the dev environment: startup fails
instead (see validate_for_environment).
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_PASS_SECRET = "dev-only-pass-secret-change-me"  # noqa: S105 - refused outside dev
DEV_VISITOR_SECRET = "dev-only-visitor-token-secret-change-me"  # noqa: S105 - refused outside dev


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="VAMS_", env_file=".env", extra="ignore", populate_by_name=True)

    # Fail closed: with nothing configured the server behaves as prod, so it refuses dev sign-in and the
    # dev pass secret and won't start until it is configured. Dev and test opt in with VAMS_APP_ENV.
    app_env: Literal["dev", "test", "staging", "prod"] = "prod"
    database_url: str = "postgresql+psycopg://vams:vams@localhost:5432/vams"

    # Staff auth. "dev" trusts X-Dev-* headers and must be chosen explicitly (VAMS_AUTH_MODE=dev); it is
    # refused outside dev/test. "entra" is Microsoft Entra ID (M365) SSO: OIDC authorization-code flow
    # handled by the backend (app/modules/auth), then a signed HttpOnly session cookie.
    auth_mode: Literal["dev", "entra"] = "entra"

    # Microsoft Entra ID app registration. Both the VAMS_ENTRA_* names and the MS_* names are accepted.
    entra_tenant_id: str = Field(default="", validation_alias=AliasChoices("VAMS_ENTRA_TENANT_ID", "MS_TENANT_ID"))
    entra_client_id: str = Field(default="", validation_alias=AliasChoices("VAMS_ENTRA_CLIENT_ID", "MS_CLIENT_ID"))
    entra_client_secret: SecretStr = Field(
        default=SecretStr(""), validation_alias=AliasChoices("VAMS_ENTRA_CLIENT_SECRET", "MS_CLIENT_SECRET"))
    # Microsoft's login host. Configurable so an air-gapped cluster can point at an egress proxy or mirror.
    entra_authority: str = Field(default="https://login.microsoftonline.com",
                                 validation_alias=AliasChoices("VAMS_ENTRA_AUTHORITY", "MS_AUTHORITY"))
    # Where Entra sends the browser back. Must match a Web redirect URI on the app registration.
    # Empty means "<public base URL>/api/auth/callback".
    entra_redirect_uri: str = Field(default="",
                                    validation_alias=AliasChoices("VAMS_ENTRA_REDIRECT_URI", "MS_REDIRECT_URI"))
    # Roles every signed-in tenant user gets even without an Entra app role, e.g. "host". Empty = none.
    entra_default_roles: str = Field(default="", validation_alias=AliasChoices("VAMS_ENTRA_DEFAULT_ROLES"))
    entra_http_timeout_seconds: float = Field(default=10.0, gt=0, le=60)
    # Microsoft Graph, used read-only to sync the host directory (needs the User.Read.All application permission
    # with admin consent). Configurable like the authority so an air-gapped cluster can use a proxy or mirror.
    graph_base_url: str = Field(default="https://graph.microsoft.com/v1.0",
                                validation_alias=AliasChoices("VAMS_GRAPH_BASE_URL", "MS_GRAPH_BASE_URL"))
    # Safety stop for the directory sync: refuse to deactivate more than this share of synced staff in one run
    # (a wrong filter or a partial Graph answer must not wipe the host list). The admin can force it.
    directory_max_deactivate_ratio: float = Field(default=0.2, ge=0, le=1)
    # The backend's own public URL (used for the default redirect URI).
    public_base_url: str = Field(default="http://localhost:8000",
                                 validation_alias=AliasChoices("VAMS_PUBLIC_BASE_URL", "BACKEND_BASE_URL"))
    # Where the browser lands after sign-in (a relative "next" path is appended).
    frontend_base_url: str = "http://localhost:5173"
    # HMAC secret for the staff session cookie. Required (32+ characters) when auth_mode is entra.
    session_secret: SecretStr = SecretStr("")
    session_hours: int = Field(default=10, ge=1, le=24)

    # HMAC secret that signs QR pass tokens.
    pass_signing_secret: SecretStr = SecretStr(DEV_PASS_SECRET)

    timezone: str = "Asia/Kolkata"
    # How early before the booked start time a visitor may check in.
    early_checkin_minutes: int = Field(default=60, ge=0, le=24 * 60)

    # Photo storage. "local" writes under photo_dir (dev only); MinIO comes later.
    storage_backend: Literal["local"] = "local"
    photo_dir: Path = Path("var/photos")
    max_photo_bytes: int = 2 * 1024 * 1024

    cors_origins: list[str] = ["http://localhost:5173"]

    # Email. "off" drops mail, "log" writes it to the server log only, "send" delivers it through Microsoft
    # Graph (sendMail). Unset means "log" in dev/test and "off" in staging/prod. "send" is refused in dev
    # and test, so a developer machine or the test suite can never send a real email.
    mail_mode: Literal["off", "log", "send"] | None = None
    # The mailbox VAMS sends from (needs the Graph Mail.Send application permission, scoped to this mailbox).
    mail_sender: str = Field(default="", validation_alias=AliasChoices("VAMS_MAIL_SENDER", "MS_SERVICE_ACCOUNT_EMAIL"))
    # How long an Approve / Reject link in the host email stays valid (it also ends with the visit date).
    host_action_link_hours: int = Field(default=72, ge=1, le=24 * 14)

    # Visitor sign-in: an OTP on the registered mobile, then a short-lived signed visitor token (HS256 JWT)
    # sent in the X-Visitor-Token header. The secret also keys the stored OTP hashes.
    visitor_token_secret: SecretStr = SecretStr(DEV_VISITOR_SECRET)
    visitor_token_minutes: int = Field(default=30, ge=5, le=240)
    # Dev only: every OTP is this code (e.g. 123456), so the flow works without SMS. Refused outside dev/test.
    otp_dev_code: str = Field(default="", pattern=r"^(\d{6})?$")
    otp_expiry_seconds: int = Field(default=300, ge=60, le=900)
    otp_resend_after_seconds: int = Field(default=30, ge=10, le=300)
    otp_max_resends: int = Field(default=3, ge=0, le=10)  # within otp_window_minutes
    otp_max_wrong_attempts: int = Field(default=5, ge=1, le=10)
    otp_window_minutes: int = Field(default=60, ge=5, le=24 * 60)

    def validate_for_environment(self) -> None:
        if self.app_env in ("staging", "prod"):
            if self.auth_mode == "dev":
                raise RuntimeError("VAMS_AUTH_MODE=dev is not allowed in staging or prod.")
            if self.pass_signing_secret.get_secret_value() == DEV_PASS_SECRET:
                raise RuntimeError("Set VAMS_PASS_SIGNING_SECRET; the dev default is not allowed here.")
            if self.storage_backend == "local":
                raise RuntimeError("Local photo storage is dev only; configure object storage.")
            if self.visitor_token_secret.get_secret_value() == DEV_VISITOR_SECRET:
                raise RuntimeError("Set VAMS_VISITOR_TOKEN_SECRET; the dev default is not allowed here.")
            if self.otp_dev_code:
                raise RuntimeError("VAMS_OTP_DEV_CODE is dev only; remove it.")
        if self.auth_mode == "entra":
            missing = [name for name, value in (
                ("VAMS_ENTRA_TENANT_ID / MS_TENANT_ID", self.entra_tenant_id),
                ("VAMS_ENTRA_CLIENT_ID / MS_CLIENT_ID", self.entra_client_id),
                ("VAMS_ENTRA_CLIENT_SECRET / MS_CLIENT_SECRET", self.entra_client_secret.get_secret_value()),
            ) if not value]
            if missing:
                raise RuntimeError("Entra sign-in needs " + ", ".join(missing) + ".")
            if len(self.session_secret.get_secret_value()) < 32:
                raise RuntimeError("Set VAMS_SESSION_SECRET (32+ random characters) for Entra sign-in.")
        if self.mail_mode == "send":
            if self.app_env in ("dev", "test"):
                raise RuntimeError("VAMS_MAIL_MODE=send is not allowed in dev or test; use log.")
            if not self.mail_sender:
                raise RuntimeError("VAMS_MAIL_MODE=send needs VAMS_MAIL_SENDER (or MS_SERVICE_ACCOUNT_EMAIL).")
            if not (self.entra_tenant_id and self.entra_client_id and self.entra_client_secret.get_secret_value()):
                raise RuntimeError("VAMS_MAIL_MODE=send needs the Microsoft 365 tenant id, client id and secret.")
        if len(self.visitor_token_secret.get_secret_value()) < 32:
            raise RuntimeError("VAMS_VISITOR_TOKEN_SECRET must be at least 32 characters.")
        if len(self.pass_signing_secret.get_secret_value()) < 16:
            raise RuntimeError("VAMS_PASS_SIGNING_SECRET must be at least 16 characters.")

    @property
    def effective_mail_mode(self) -> str:
        if self.mail_mode:
            return self.mail_mode
        return "log" if self.app_env in ("dev", "test") else "off"

    @property
    def redirect_uri(self) -> str:
        return self.entra_redirect_uri or self.public_base_url.rstrip("/") + "/api/auth/callback"

    @property
    def secure_cookies(self) -> bool:
        return self.app_env not in ("dev", "test")


@lru_cache
def get_settings() -> Settings:
    return Settings()
