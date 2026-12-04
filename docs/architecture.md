# Architecture (agreed so far)

- **Frontend:** React (Vite), Tailwind, shadcn/ui-style components, role-based routing (visitor, host, reception, admin, emergency). Visitor side ships as website + PWA. Separate guard app (mobile + desktop) later. English only.
- **Backend:** modular FastAPI monolith.
- **Data:** PostgreSQL + pgvector via CloudNativePG (replicas, failover, backups to MinIO; admin page can trigger backups). MinIO for documents/photos. Redis + Celery/ARQ.
- **Auth:** Entra ID / M365 SSO for staff, OTP on registered mobile for visitors, backend RBAC.
- **Passes:** static signed QR token per visit (rotating later), verified on the backend; USB-style scanners at gates; delivered by email + WhatsApp.
- **Audit:** append-only table.
- **DevOps:** GitHub monorepo, Jenkins CI/CD, GHCR, Argo CD, dev/staging/prod, Prometheus + Grafana + Loki.

