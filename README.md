# Stockora — Retail Operations Suite

Multi-tenant B2B retail operations suite for suppliers managing warehouse stock, retail customer orders, and fulfillment. Stockora combines inventory tracking, transactional order workflows, analytics, and a read-only AI assistant inside one authenticated workspace, alongside a separate public premium audio brand page (**AUREN**).

> **Verification status:** Core application code, REST APIs, UI pages, seed script, unit tests, lint, typecheck, and production build have been implemented and verified locally. Live MongoDB replica-set integration tests, seeded E2E flow, real OpenRouter streaming check, GitHub PRs, and Vercel deployment still require external credentials/infrastructure (listed under **Known gaps and next steps**).

- Live application: _Pending Vercel deployment_
- Source repository: _Pending GitHub remote_

## Implemented functionality
- [x] Single credentials login (Auth.js v5 + bcryptjs) with DB re-validation on every protected request, company isolation, and centralized RBAC.
- [x] Dashboard with period filter (`7d`/`30d`/`90d`/`365d`), role-scoped KPIs, order volume trend chart, top products, and recent orders table.
- [x] Product catalog, warehouses, inventory view (on-hand, reserved, derived available, reorder level, sorting, prefix search, low-stock filter, detail drawer), manual stock adjustment modal with required reason, and append-only stock history ledger.
- [x] Retail customers list/search/create form.
- [x] Full order lifecycle UI (`DRAFT → SUBMITTED → APPROVED → PACKED → DISPATCHED → DELIVERED`, `SUBMITTED → REJECTED`, `APPROVED/PACKED → CANCELLED`) with confirmation dialogs, `Idempotency-Key` headers, conflict refetch, and order timeline.
- [x] Atomic stock reservation, release, and deduction using MongoDB replica-set transactions, conditional `$expr` / `$inc` guards, deterministic `productId` ordering, and append-only `stockMovements` / `orderEvents` / `idempotencyKeys`.
- [x] Streaming read-only OpenRouter assistant (`POST /api/v1/assistant/chat`) with 6 allowlisted Zod-validated tools, atomic MongoDB rate limiting, usage logging (`GET /api/v1/assistant/usage` for Admin), abort/stop control, and strict financial field masking for Warehouse users.
- [x] Public **AUREN** audio showcase (`/brand`) with original generated dark-studio imagery (`public/images/auren-hero.jpg`, `public/images/auren-detail.jpg`), editorial typography, scroll-linked reveal animation (`framer-motion`), and `useReducedMotion()` fallback.
- [x] Seed script (`scripts/seed.ts`), Vitest unit tests (16/16 passing), replica-set integration test suite, Playwright smoke/lifecycle spec, and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
- [ ] Run replica-set integration tests & seed script against a live MongoDB replica set.
- [ ] Verify live OpenRouter streaming & tool calling with a real API key.
- [ ] Publish feature branches/PRs, deploy to Vercel, and record demo video.

## Technology

| Layer | Technology |
| --- | --- |
| Full-stack framework | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript |
| Database | MongoDB replica set, Mongoose `9.14.2` |
| Authentication | Auth.js / NextAuth `5.0.0-beta.32`, `bcryptjs` |
| UI & Styling | SCSS (`sass`), Tailwind CSS v4, Radix UI primitives (shadcn/ui pattern), `react-icons`, `sonner` |
| Charts & Motion | `recharts`, `framer-motion` |
| Forms & Validation | `react-hook-form`, `@hookform/resolvers`, `zod` |
| Server state | `@tanstack/react-query` |
| AI | OpenRouter Chat Completions API (server-side, read-only tool calling) |
| Testing | Vitest `3.2.4`, Playwright `1.66.1` |
| CI & Deployment | GitHub Actions, Vercel (Node.js runtime) |

Extra dependencies note: `recharts` renders the dashboard order-volume area chart; `sonner` provides accessible toast feedback; `dotenv` loads `.env` in the standalone CLI seed script; `tsx` executes `scripts/seed.ts`.

## Local setup

Verified environment: Node.js `v22.18.0`, npm `11.5.2`, Windows PowerShell. A **MongoDB replica set** is required for transactions (MongoDB Atlas M0+ or a local single-node replica set with `rs0`).

```bash
npm ci
cp .env.example .env.local
```

Configure `.env.local`:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB replica-set connection string |
| `AUTH_SECRET` | Strong private secret for Auth.js JWT signing |
| `AUTH_URL` | Application URL (e.g. `http://localhost:3000`) |
| `OPENROUTER_API_KEY` | Private OpenRouter API key (server-side only) |
| `OPENROUTER_MODEL` | Tool-capable model ID (default: `openrouter/free`) |
| `OPENROUTER_BASE_URL` | Optional override (default: `https://openrouter.ai/api/v1`) |
| `ALLOW_DEMO_SEED` | Must be `true` to run `npm run seed` |
| `ALLOW_SEED_RESET` | Optional explicit opt-in to wipe existing demo records |
| `DEMO_SEED_PASSWORD` | Optional override for seeded demo password (default: `StockoraDemo!2026`) |
| `TEST_MONGODB_URI` | Isolated replica-set URI for `npm run test:integration` |

Seed a disposable demo database (2 companies, 6 users, 4 warehouses, 440 products, 70 customers, 2,200 orders):

```bash
ALLOW_DEMO_SEED=true npm run seed
# PowerShell:
$env:ALLOW_DEMO_SEED="true"; npm run seed
```

Start development server:

```bash
npm run dev
```

### Demo accounts (created by `scripts/seed.ts`)

Default demo password unless overridden via `DEMO_SEED_PASSWORD`: `StockoraDemo!2026`.

| Company | Role | Email |
| --- | --- | --- |
| AUREN Audio Distribution | Admin | `admin@auren.demo` |
| AUREN Audio Distribution | Sales | `sales@auren.demo` |
| AUREN Audio Distribution | Warehouse | `warehouse@auren.demo` |
| Kestrel Consumer Goods | Admin | `admin@kestrel.demo` |
| Kestrel Consumer Goods | Sales | `sales@kestrel.demo` |
| Kestrel Consumer Goods | Warehouse | `warehouse@kestrel.demo` |

## Architecture

```text
src/
  app/
    (auth)/login/              Credentials sign-in
    (public)/brand/            Public AUREN editorial showcase
    (suite)/layout.tsx         Server-validated suite shell
    (suite)/dashboard/         Role-scoped KPIs, chart, top products, recent orders
    (suite)/inventory/         Products/inventory ledger, warehouses, stock history
    (suite)/orders/            Orders list, create order, order detail & timeline
    (suite)/customers/         Customer directory & create dialog
    (suite)/assistant/         Streaming AI assistant & Admin usage logs
    api/auth/[...nextauth]/    Auth.js route handler
    api/v1/                    REST API route handlers (Node.js runtime)
  modules/                     Domain models, validation, services & feature UI
  components/{ui,layout,common}/
  lib/                         db, auth, permissions, money, validation, api-handler, rate-limit, openrouter
  providers/                   SessionProvider, QueryClientProvider, Toaster
  styles/                      tokens.scss, globals.scss
  types/                       Shared domain & next-auth module augmentations
scripts/seed.ts                Disposable demo DB seeder
tests/{unit,integration,e2e}/  Vitest unit/integration & Playwright specs
.github/workflows/ci.yml       GitHub Actions CI with MongoDB 7 replica set
```

## Permissions and security

| Capability | Admin | Sales | Warehouse |
| --- | --- | --- | --- |
| Dashboard / inventory read | Yes (with financials) | Yes (with financials) | Yes (no pricing/revenue) |
| Manage products / warehouses | Yes | No | No |
| Adjust stock (with reason) | Yes | No | Yes |
| Manage customers / create & edit drafts / submit | No | Yes | No |
| Approve / reject / cancel approved or packed | Yes | No | No |
| Pack / dispatch / deliver | No | No | Yes |
| AI assistant chat | Yes | Yes | Yes (financial filters blocked) |
| AI usage logs | Yes | No | No |

- `tenantId` is always resolved server-side from the authenticated MongoDB user record — never from client payloads.
- Cross-tenant resource IDs return `404`; role violations return `403`.
- Protected layout redirects are UX-only; every API route handler calls `requirePermission()` / `requireAuth()`.
- Warehouse responses omit `unitPrice`, `totalAmount`, `orderValuePaise`, and `revenuePaise` across APIs, dashboard, and AI tools.

## Concurrency & idempotency design

- State transitions live in `src/modules/orders/state-machine.ts` (`validateTransition`).
- Every mutation executes in `withTransaction()` (`src/lib/db.ts`) using MongoDB's retryable transaction callback with snapshot read concern and majority write concern.
- `transitionOrder()` (`src/modules/orders/service.ts`):
  1. Verifies role permission (`403`) upfront.
  2. Claims `(tenantId, userId, Idempotency-Key)` with SHA-256 request fingerprint (`409` on mismatch, replay on identical completed key).
  3. Conditionally claims the order via `{ _id, tenantId, status: expectedStatus }`.
  4. Loops sequentially (no `Promise.all`) over items sorted deterministically by `productId` using conditional `$expr` / `$inc` updates (`onHand - reserved >= qty` for reservation and manual stock reduction; `onHand >= qty && reserved >= qty` for dispatch; `reserved >= qty` for release).
  5. Writes append-only `stockMovements` and `orderEvents` and marks the idempotency record `COMPLETED` in the same transaction.

## Verified local commands

Results recorded on this machine (`Node v22.18.0`, `npm 11.5.2`):

| Command | Status | Result |
| --- | --- | --- |
| `npm run typecheck` | Passed | Exit `0` (0 errors) |
| `npm run test` | Passed | `4/4` test files, `16/16` unit tests passed |
| `npm run lint` | Passed | Exit `0` (0 errors, 0 warnings) |
| `npm run build` | Passed | Exit `0`, all 31 routes built (1 Sass `@import` deprecation warning for Tailwind v4 CSS import) |
| `npm run test:integration` | Not yet run | Requires `TEST_MONGODB_URI` pointing to a MongoDB replica set (tests skip safely when unset) |
| `npm run test:e2e` | Not yet run | Requires running app server (full lifecycle flow requires `E2E_ENABLE_SEEDED_FLOW=true` and seeded replica set) |

## Known gaps and next steps
- Provide a disposable MongoDB Atlas or local Docker replica-set URI to execute `npm run seed`, `npm run test:integration` (including competing-approval and dispatch/cancel race tests), and the full seeded Playwright E2E lifecycle.
- Configure `OPENROUTER_API_KEY` and verify live tool calling + streaming behavior end-to-end against the chosen `OPENROUTER_MODEL`.
- Visually inspect rendered pages at `375px`, `768px`, and `1440px` once connected to a seeded database.
- Next.js 16 prints a deprecation notice for `src/middleware.ts` (suggesting migration to `proxy.ts`); kept as `middleware.ts` for compatibility with NextAuth v5 beta — revisit after upgrading NextAuth.
- Sass prints one deprecation warning on `@import "tailwindcss";` inside `src/styles/globals.scss` (harmless CSS import pass-through).
- Optional React Native warehouse app and Shopify/WooCommerce integration were not attempted.
- Create the 7 feature branches/PRs (`auth-multitenancy`, `inventory`, `order-workflow`, `suite-dashboard`, `brand-website`, `ai-assistant`, `testing-deployment`), push to GitHub, and deploy to Vercel upon owner approval.

See [AI_WORKFLOW.md](./AI_WORKFLOW.md) for the development process and genuine errors caught/fixed during implementation.
