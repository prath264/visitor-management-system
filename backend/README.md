# VAMS backend

Modular FastAPI monolith for the Acme Visitor and Access Management System.
Built so far: **Phase 0 foundation + the reception desk APIs**. Everything else
(visitor OTP portal, host portal, notifications, MinIO, Entra ID SSO) comes later.

## Layout

```
app/
  core/        config, database, error format, clock, staff auth + RBAC
  modules/
    reception/ dashboard summary, walk-in registration, security approve/reject, check-in/out
    visits/    the shared visit record, schemas, Request ID generator
    locations/ sites and versioned location policy (same rules as frontend/src/lib/schedule.js)
    directory/ host (employee) search
    passes/    signed QR pass token
    audit/     append-only audit log
    storage/   visitor photo storage (local folder in dev; MinIO later)
  scripts/seed_dev.py   placeholder sites and hosts for a dev database
alembic/       migrations (0001 creates the reception tables)
tests/         pytest suite, runs against a throwaway PostgreSQL database
```

## Run locally

Needs Python 3.12 and [uv](https://docs.astral.sh/uv/), plus PostgreSQL 16 (Docker Desktop or a local install).

```bash
cd backend
uv sync
cp .env.example .env                    # dev settings; with no .env the server acts as prod and won't start
docker compose up -d db                 # or point VAMS_DATABASE_URL at your own Postgres
uv run alembic upgrade head             # creates the tables (get approval first on shared DBs)
uv run python -m app.scripts.seed_dev   # optional placeholder sites + hosts, insert-only
uv run uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/api/docs (dev only). The frontend dev server already proxies `/api` here.

## Tests

```bash
createdb vams_test   # a throwaway database; its name must end in _test
VAMS_TEST_DATABASE_URL=postgresql+psycopg://USER:PASS@localhost:5432/vams_test uv run pytest
uv run ruff check .
```

The suite **wipes and re-migrates the `_test` database** on every run, then rolls back each test.
It refuses to start if the database name does not end in `_test`.

## Staff sign-in: Microsoft 365 (Entra ID)

With `VAMS_AUTH_MODE=entra` staff sign in with their Acme Microsoft account (OIDC authorization code + PKCE,
handled by the backend; the browser never sees a Microsoft token):

| Endpoint | What it does |
|---|---|
| `GET /api/auth/login?next=/reception` | redirects to Microsoft |
| `GET /api/auth/callback` | checks state, exchanges the code, validates the ID token (signature from the tenant keys, RS256 only, issuer, audience, tenant, expiry, nonce), maps roles, sets the `vams_session` HttpOnly cookie, audits `STAFF_SIGNED_IN`, redirects to the app |
| `POST /api/auth/logout` | clears the session cookie |
| `GET /api/auth/me` | the signed-in user, roles and locations |

Roles come from **Entra app roles** in the ID token (`roles` claim): define app roles with values
`Reception`, `Security`, `Host`, `Admin`, `Emergency` (a `VAMS.` prefix is also fine) and assign users or groups.
`VAMS_ENTRA_DEFAULT_ROLES=host` gives every tenant user the host role. A user with no VAMS role is refused
(`NO_ROLE`). Hosts are matched to the employee directory by email, so their user id is the employee id.
Location assignments for Entra users are not stored yet: admin spans all sites, other roles get none.

Settings are in `.env.example` (`MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `BACKEND_BASE_URL`,
`VAMS_SESSION_SECRET`). Microsoft URLs come from `VAMS_ENTRA_AUTHORITY`, so an air-gapped cluster can use an
egress proxy (standard `HTTPS_PROXY`) or mirror. Live check of the app registration, printing only OK/FAIL and
Microsoft error codes: `uv run python -m app.scripts.entra_check`.

### Dev sign-in

With `VAMS_AUTH_MODE=dev` (dev/test only) the API instead trusts these headers:

```
X-Dev-User-Id: rcp01
X-Dev-User-Name: Reception One
X-Dev-Roles: reception          # reception | security | host | admin | emergency, comma separated
X-Dev-Locations: HO-MAIN         # sites this person is assigned to, comma separated (admin: all sites)
```

Settings fail closed: with nothing configured, `VAMS_APP_ENV` is `prod` and `VAMS_AUTH_MODE` is `entra`,
so dev sign-in has to be switched on explicitly (`.env.example` and `docker-compose.yml` do this).
The server refuses to start in `staging` or `prod` with dev auth, the dev pass secret, or local photo storage.

Staff only see and act on visits at their assigned locations (doc 24.10, 25.10). A pass scanned at the
wrong site is refused with `WRONG_LOCATION` and audited as REJ-06.

## Host directory (staff from Microsoft 365)

Visitors and reception pick a host from the `employee` table. It is filled from Microsoft 365 with a
**read-only** Microsoft Graph call (it reads users; it never sends mail and needs no mail permission).

One-time setup on the app registration (Entra admin centre > App registrations > VAMS > API permissions):
add **Microsoft Graph > Application permissions > User.Read.All**, then **Grant admin consent**.

Run a sync (uses the same `MS_TENANT_ID` / `MS_CLIENT_ID` / `MS_CLIENT_SECRET` as sign-in; prints counts only):

```
uv run python -m app.scripts.sync_directory            # or: POST /api/admin/directory/sync (admin only)
```

- Member accounts are synced with the Entra object id as employee id; guests and unnamed accounts are skipped.
- Disabled or removed accounts become inactive (never deleted; old visits still point at them).
- Safety stop: a run that would deactivate more than 20% of synced staff
  (`VAMS_DIRECTORY_MAX_DEACTIVATE_RATIO`) is refused unless run with `--force` / `?force=true`.
- Dev-seeded hosts (`seed_dev`, source `manual`) are never changed by the sync.
- Graph's URL is `VAMS_GRAPH_BASE_URL` (default `https://graph.microsoft.com/v1.0`) for an egress proxy or mirror.
- Every run is audited as `DIRECTORY_SYNCED`. A scheduled run (Kubernetes CronJob) comes with the k8s setup.

`GET /api/hosts/search?q=` needs 3+ characters, matches every typed word in the name, and returns name and
department only. Staff can call it; visitors will use their OTP token once the visitor APIs exist. Until then
dev/test accept the frontend's mock visitor token (`X-Visitor-Token: mock.<mobile>`); staging/prod do not.

## Host approval email

When a visit enters `PENDING_HOST_APPROVAL`, VAMS emails the host an approval request (visitor name, company,
masked mobile, visitor type, date and time, location, purpose, remarks; goods details once those flows exist)
with **Approve** and **Reject** buttons, and emails the visitor a "request received" receipt (no OTP in it).
After the host decides, the host gets a confirmation email.

- Buttons open the frontend page `/host/decision?token=…&action=approve|reject`; the page shows the visit and
  the host confirms there. Nothing is decided on a GET, so mail scanners that prefetch links can't decide.
- `POST /api/host-actions/preview {token}` returns the visit summary; `POST /api/host-actions/decide
  {token, decision: APPROVE|REJECT, remarks}` records it. Reject needs remarks (shown to the visitor, code REJ-04).
- The token is 32 random bytes, sent only in the email; the database stores its SHA-256. It is tied to one
  visit and one host, single-use, expires after `VAMS_HOST_ACTION_LINK_HOURS` (72) or at the end of the visit
  date, and a newer email replaces it. It stops working if the visit's host changes or the host is deactivated.
- Only the assigned host can decide. If the browser carries a staff session (reception, security, admin or
  another host), the decision is refused. Refused attempts are audited as `HOST_DECISION_DENIED`.
- Errors: `INVALID_TOKEN` 400, `TOKEN_EXPIRED` 410, `ALREADY_DECIDED` 409 (`details.status`),
  `NOT_ASSIGNED_HOST` 403, `VALIDATION_ERROR` 422.

### Mail modes (`VAMS_MAIL_MODE`)

| Mode | What happens | Default |
|---|---|---|
| `off` | Nothing is sent; outbox rows are marked SKIPPED | staging / prod until configured |
| `log` | Mail is written to the server log (full text in dev/test, recipient masked elsewhere) | dev / test |
| `send` | Sent with Microsoft Graph `POST /users/{sender}/sendMail` | never allowed in dev or test |

Every mail is a row in `mail_outbox`, written in the same transaction as the change that causes it, and every
outcome is audited (`MAIL_SENT`, `MAIL_LOGGED`, `MAIL_SKIPPED`, `MAIL_FAILED`). Retry failed mail with
`uv run python -m app.scripts.send_mail --retry-failed`.

**Before `send` can be switched on (Prath / M365 admin):**
1. Add the Microsoft Graph **Mail.Send** *application* permission to the VAMS app registration and grant admin consent.
2. Sender mailbox (chosen by Prath): **`eoffice@acme.example`**. Set `MS_SERVICE_ACCOUNT_EMAIL=eoffice@acme.example` (or `VAMS_MAIL_SENDER`).
3. Limit the app to `eoffice@acme.example` with an Exchange Online application access policy (`New-ApplicationAccessPolicy`),
   so Mail.Send can't send as anyone else.
4. Set `VAMS_FRONTEND_BASE_URL` to the real HTTPS address hosts can open, then test on staging with `send`.

## Visitor portal API

Visitors sign in with an OTP on their mobile, then send the returned token in the `X-Visitor-Token` header
(valid 30 minutes; 401 `UNAUTHENTICATED` means sign in again).

| Method and path | Body | Result |
|---|---|---|
| POST `/api/visitor/otp/send` | `{mobile}` | `{expiresInSeconds, resendAfterSeconds, resendsLeft}` |
| POST `/api/visitor/otp/verify` | `{mobile, otp}` | `{token, expiresInSeconds}` |
| POST `/api/visitor/photo` | multipart `photo` | `{photoKey}` |
| POST `/api/visits` | visit fields (no mobile: it comes from the token) | 201 visit, `PENDING_HOST_APPROVAL` |
| GET `/api/visitor/visits` | | `{items: [visit]}` (this mobile only) |
| GET `/api/visitor/visits/{id}` | | visit; `passToken` only while `APPROVED` |
| POST `/api/visitor/visits/{id}/cancel` | `{reason}` | visit, `CANCELLED`, pass and host links revoked |
| POST `/api/visitor/visits/{id}/reschedule` | `{date, startTime, endTime, reason}` | visit, back to host approval |

There is no SMS gateway yet. In dev, `VAMS_OTP_DEV_CODE=123456` makes every OTP that code; without it the code
is random. Either way it is written to the server log (logger `vams.otp`). Staging and prod refuse to send
(503 `OTP_SMS_NOT_CONFIGURED`) until SMS is wired. OTP limits: 5 minutes, resend after 30 seconds, 3 resends
an hour, locked after 5 wrong tries.

A submitted request queues the host approval email and the visitor receipt in the mail outbox. In log mode
(the dev default) nothing is sent: the full email, with its Approve / Reject links, is written to the log.

## Host portal API

For the signed-in staff member's own requests (`visit.hostId` = their user id). Nobody else sees or decides them.

- GET `/api/host/summary` gives `{pending, expectedToday, insideNow, overdueOrNoShow}`.
- GET `/api/host/visits?view=approvals|visits&filter=&q=&from=&to=` gives `{items}`, each a visit plus
  `hostDecision`. Approvals filters: pending, approved, rejected, all. Visits filters: upcoming, inside,
  completed, cancelled, expired, no_show, all.
- GET `/api/host/visits/{id}`
- POST `/api/host/visits/{id}/approve` `{remarks?}` and `/reject` `{remarks}`.

## Reception API

All under `/api/reception`, roles `reception`, `security` or `admin`. Errors are always
`{"error": {"code", "message", "details"?}}`, using the same codes as the frontend mocks.

| Method | Path | What it does |
|---|---|---|
| GET | `/summary?locationId=` | `{stats, visitorTrend, recentActivity}`, same shape as `frontend/src/mock/reception.js` |
| GET | `/expected?locationId=` | Today's visitors in start-time order |
| GET | `/visits?date=&status=&q=&locationId=&page=&pageSize=` | Visitor log and search (name, mobile, company, Request ID) |
| GET | `/visits/{id}` | One visit |
| POST | `/visits/{id}/pass/reprint` | Returns the QR token of a current pass to reprint or resend it; audited as `PASS_REPRINTED` |
| POST | `/photo` (multipart `photo`) | Live photo, JPEG/PNG up to 2 MB → `{photoKey}` |
| POST | `/visits` | Walk-in registration → `PENDING_HOST_APPROVAL` (or `APPROVED` where the location needs no host approval) |
| POST | `/visits/{id}/security-approve` `{remarks?}` | Role `security` only: approves the security step and issues the pass |
| POST | `/visits/{id}/security-reject` `{code, remarks}` | Role `security` only: approval-stage codes (REJ-01..08, REJ-14, REJ-15), remarks always required |
| POST | `/check-in` `{passToken}` or `{requestId}`, `identityCheck` | Single entry, on the visit date, from 60 min before start until end. `identityCheck`: `PASS` admits, `FAIL` refuses (REJ-03), `MANUAL_REVIEW` puts the visit `ON_HOLD` (409 `ON_HOLD`, no entry) |
| POST | `/check-out` `{passToken}` or `{requestId}` | Closes the visit |

Also: `GET /api/locations`, `GET /api/locations/{id}/policy` (public), `GET /api/hosts/search?q=` (staff),
`GET /api/health`, `GET /api/health/ready`.

### Business rules applied

- Walk-in uses the same location policy as pre-registration (doc 24.9), except the same-day notice rule.
- Host approval still applies to walk-ins (doc 11). Only the named host approves or rejects the host
  step (Prath decisions D3, D4): reception, security and admin cannot, even after a phone call, and
  reception can only remind the host. `visits.approvals.host_approve` holds the host's approval logic;
  the host portal API that calls it is not built yet.
- Identity check at the gate (decision D1): `MANUAL_REVIEW` sets status `ON_HOLD`, `holdReason`
  `IDENTITY_REVIEW`, audited as `VISIT_HELD`. A held visit cannot check in. Who releases a hold is
  not decided yet, so there is no release action.
- Location policy is versioned (decision D2): `location_policy` keeps every version, a trigger stops
  edits and deletes, and each visit stores `policy_version_id`, the version it was registered under.
  Later steps use that version, not the location's current one. Changes go through
  `locations.service.set_policy`, which closes the old version and is audited as `POLICY_CHANGED`.
- Passes are single entry. Refused check-ins and check-outs are written to the audit log, including
  forged or unreadable QR codes (stored as a short fingerprint, never the token) and unknown Request IDs.
- QR token `VAMS1.<request id>.<pass id>.<signature>` holds no personal data and is always re-checked
  against the database. `passToken` is returned only when a pass is issued (walk-in with no approval
  needed, host or security approval) and by the audited reprint call. Lists, lookups and gate responses never carry it.
- Request IDs are `VR-YYYY-NNNNNN` from a per-year counter (decision D1, recommended option).
- Statuses use one value per pair from doc 15: `APPROVED`, `CHECKED_IN`, `CHECKED_OUT` (decision D2, recommended option).
- `audit_event` is append-only: a database trigger refuses UPDATE, DELETE and TRUNCATE.
- Migration 0001 refuses to downgrade unless `VAMS_ALLOW_DESTRUCTIVE_DOWNGRADE=yes`.
