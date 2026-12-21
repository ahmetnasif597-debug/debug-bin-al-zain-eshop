# بن الزين — Bin Al-Zain Coffee Shop

Arabic e-commerce web application for Bin Al-Zain coffee and food products. Customers browse products, add items to cart, and place orders. Admins manage products, categories, orders, customers, and send notifications — all from a dedicated admin panel.

---

## Project Structure

```
bin-alzain/
├── backend/              ← Express API server (self-contained)
│   ├── src/
│   │   ├── db/           ← PostgreSQL schema (Drizzle ORM)
│   │   │   └── schema/   ← all table definitions
│   │   ├── schemas/      ← Zod validation schemas (request/response)
│   │   ├── routes/       ← API route handlers
│   │   ├── lib/          ← logger, object storage helpers
│   │   ├── app.ts        ← Express app setup
│   │   └── index.ts      ← server entry point (default port: 4000)
│   ├── build.mjs         ← esbuild bundler script
│   ├── drizzle.config.ts ← DB migration config
│   └── package.json      ← all backend dependencies
│
├── frontend/             ← React + Vite frontend (self-contained)
│   ├── src/
│   │   ├── components/   ← UI components (admin, layout, shared)
│   │   ├── pages/        ← route pages (home, cart, admin/*)
│   │   ├── context/      ← React context providers
│   │   ├── hooks/        ← custom hooks
│   │   └── lib/
│   │       └── api-client/ ← generated React Query API hooks
│   ├── public/           ← static assets (logo, images, favicon)
│   ├── index.html
│   ├── vite.config.ts    ← Vite config (proxies /api → backend:4000)
│   └── package.json      ← all frontend dependencies
│
├── package.json          ← root: installs both + starts both with concurrently
├── start.sh              ← one-click startup script
├── .env.example          ← all required environment variables
└── .replit               ← Replit configuration
```

---

## Quick Start (New Environment)

### 1. Set environment variables
Copy `.env.example` to `.env` and fill in:
- `DATABASE_URL` — PostgreSQL connection string
- `ADMIN_PASSWORD_HASH` — bcrypt hash of admin password (see below)

### 2. Generate admin password hash
```bash
cd backend && pnpm admin:hash
```
Type a strong password when asked (at least 12 characters with upper case, lower case, a digit and a symbol). The password is not echoed and not saved. Copy the printed `ADMIN_PASSWORD_HASH=...` line to your environment. There is no default password and plain-text `ADMIN_PASSWORD` is rejected in production.

### 3. Install and run
```bash
npm install      # installs root + backend + frontend automatically
npm run dev      # starts API (port 4000) + Frontend (port 3000) together
```

Or simply:
```bash
./start.sh
```

### 4. Push database schema (first time only)
```bash
cd backend && DATABASE_URL=<your_url> npx drizzle-kit push --config drizzle.config.ts
```

---

## NPM Scripts (root)

| Command | Description |
|---------|-------------|
| `npm install` | Installs root + backend + frontend deps automatically |
| `npm run dev` | Start both API (port 4000) and frontend (port 3000) |
| `npm run build` | Build both for production |
| `npm run start` | Run production builds of both services |
| `npm run db:push` | Push schema changes to database |

---

## Stack

- **Frontend**: React 18, Vite 7, TypeScript, TailwindCSS v4, React Query, Wouter, Framer Motion, Radix UI
- **Backend**: Express 5, TypeScript, esbuild (bundled)
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (schemas in `backend/src/schemas/`)
- **Images**: Cloudinary (cloud-based, serverless-compatible)
- **Auth**: session-based (express-session), bcrypt for admin, SHA-256 for customers

---

## Required Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `ADMIN_PASSWORD_HASH` | ✅ | bcrypt hash (cost >= 12) of admin panel password. In production the server refuses to start without a valid hash. Plain-text `ADMIN_PASSWORD` is not allowed in production. |
| `SESSION_SECRET` | ✅ | random string for session encryption (required — server refuses to start without it) |
| `CLOUDINARY_CLOUD_NAME` | ✅ (for uploads) | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | ✅ (for uploads) | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | ✅ (for uploads) | Cloudinary API secret |
| `UPSTASH_REDIS_REST_URL` | ✅ (production) | Upstash Redis REST URL — shared storage for rate limits across serverless instances |
| `UPSTASH_REDIS_REST_TOKEN` | ✅ (production) | Upstash Redis REST token |
| `REDIS_URL` | optional | Redis connection URL (e.g. Upstash) |
| `CRON_SECRET` | ✅ (for cron) | Shared secret for `POST /api/cron/daily-rollup`. Sent as `Authorization: Bearer <secret>`. Without it the cron endpoint returns 503 (fail-closed). Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |

---

## Admin Panel

Access at `/admin`. The password comes from the environment only — set `ADMIN_PASSWORD_HASH` (generated with `cd backend && pnpm admin:hash`); there is no default in the code. Plain-text `ADMIN_PASSWORD` is only accepted in development with a strong password and never in production.

### Security notes
- Never commit backups or database dumps (`backups/`, `*.dump`, `*.sql.gz` are ignored by Git).
- Rate limits (login, register, forgot/reset password, admin login, `POST /api/orders`) use Upstash Redis when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set; otherwise they fall back to local memory (not shared across serverless instances).
- `POST /api/orders` ignores client-sent prices and recomputes every item and the total from database product prices (guest checkout is still allowed). Limits: 50 items max, 1–1000 per item, 5000 total quantity, weights 1–10000 g, body size 100 KB.
- Push subscriptions: `DELETE /api/push/unsubscribe` (customer only) deletes only the caller's own subscription. Admins use `DELETE /api/admin/push/unsubscribe` with `{ endpoint, customerId? }`.

Features: Dashboard stats, Products, Categories, Orders, Customers, Notifications, Store Settings.

---

## User Preferences

- UI language: Arabic (RTL), text in Arabic throughout
- Currency: Syrian Pound (ل.س)
- Auth: phone number (not email) for customer login/register
- Design: warm beige/brown color palette matching brand
