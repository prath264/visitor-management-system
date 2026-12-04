# Visitor & Access Management System (VAMS)

An enterprise visitor management system: visitors register online, hosts approve from their Microsoft 365 account, reception issues a signed QR pass, and security checks people in and out at the gate. Every step is written to an append-only audit log.

Branding and sample data in this repo are fictional ("Acme"). Work in progress.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Microsoft 365](https://img.shields.io/badge/Microsoft_365-Entra_ID-0078D4?logo=microsoft&logoColor=white)
![Jenkins](https://img.shields.io/badge/CI-Jenkins-D24939?logo=jenkins&logoColor=white)

<!-- Add a screenshot: save it as docs/screenshot.png and uncomment the line below. -->
<!-- ![Reception dashboard](docs/screenshot.png) -->

## Features

- **Microsoft 365 sign-in for staff**: OIDC authorization code + PKCE handled by the backend; ID token signature, issuer, audience, tenant and nonce are validated; the browser only gets an HttpOnly session cookie.
- **Host directory synced from Microsoft Graph**, so visitors pick a real employee as their host.
- **Visitor portal** with mobile OTP sign-in, visit types (single, group, contractor, goods) and per-location rules.
- **Approval workflow**: host approves or rejects by email link; reception handles walk-ins, check-in and check-out.
- **Signed QR passes** verified on the backend: a QR code alone never grants entry.
- **Append-only audit log** of every approval, rejection, entry and exit.
- **Role-based portals**: visitor, host, reception, security gate, admin, emergency.

## Architecture

```
Visitor / Host / Reception / Gate (React + Vite, PWA)
                 │  /api
                 ▼
FastAPI modular monolith ──▶ PostgreSQL (Alembic migrations)
   │            │
   │            └──▶ Microsoft Graph (directory sync, email)
   └──▶ Microsoft Entra ID (staff SSO)
```

| Layer | Tech |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, uv |
| Auth | Microsoft Entra ID (OIDC + PKCE), signed session cookies, RBAC; OTP for visitors |
| Database | PostgreSQL 16 |
| CI | Jenkins multibranch pipeline: lint, build, tests on every branch |
| Planned | Kubernetes (Kustomize overlays), Argo CD, MinIO, Prometheus + Grafana |

Backend modules live in `backend/app/modules/`: `auth`, `visitor`, `visits`, `host`, `reception`, `passes`, `directory`, `locations`, `notifications`, `audit`, `storage`.

## Run it

**Frontend** (runs on built-in mock data, no backend needed):

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 and pick a role on the mock sign-in page. The visitor portal is at `/visit`.

**Backend**: see [backend/README.md](backend/README.md) for setup, Microsoft 365 configuration and the API.

**Tests**: 139 backend tests (pytest, against a throwaway PostgreSQL database) plus ESLint and Ruff:

```bash
make check          # Windows: .\scripts\check.ps1
```

## Security notes

- Secrets have no working defaults outside dev: the app refuses to start in staging or prod without a signing secret, session secret and object storage.
- Email sending and OTP dev codes are blocked outside their allowed environments, so no real email or test code can leak from a developer machine.
- `.env` files are git-ignored; see `backend/.env.example` for every setting.
