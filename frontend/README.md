# VAMS frontend

React 19 + Vite, Tailwind CSS v4, shadcn/ui-style components (`src/components/ui`), React Router 7, Recharts, lucide-react icons.

```bash
npm install
npm run dev     # http://localhost:5173
npm run lint
npm run build
```

## Structure

```
src/
├── auth/            # mock AuthContext + role definitions (nav per role)
├── components/ui/   # Button, Card, Badge, Field, Input (shadcn-style, cva + tailwind-merge)
├── components/brand # Acme logo
├── layouts/         # AppShell + Acme header (helpline strip, text size, theme)
├── lib/             # utils, schedule.js (location-policy date/time checks)
├── routes/          # RequireRole guard (UX only; backend enforces RBAC)
├── mock/            # fake data and mock APIs until FastAPI exists (visitor, host, reception)
└── pages/
    ├── reception/   # dashboard (built; tiles lead to "coming soon")
    ├── visitor/     # public visitor portal /visit: OTP, register, My Pass (built, UC-01)
    ├── host/        # host portal: home, My Approvals, My Visitors, alert settings (built)
    ├── admin/ emergency/   # placeholders
    └── common/      # mock staff login, "coming soon"
```

Staff sign-in is mocked: `/login` lets you pick a staff role (Entra ID SSO later). Visitors don't use it: the visitor portal at `/visit` is public and uses a mock mobile OTP. All data is mock data except the visitor host search, which calls the backend's `/api/hosts/search` (staff synced from Microsoft 365; run the backend on port 8000, or set `VITE_MOCK_HOSTS=true` to use the demo list); the visitor and host mocks don't share a store yet. Colours and logo are placeholders (tokens in `src/index.css`). The Urbanist font is bundled with the app (no web font requests) so it works on air-gapped deployments.
