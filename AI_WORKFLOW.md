# AI Workflow — Stockora

This document records the actual AI tools, engineering checks, and genuine errors encountered and corrected while building Stockora. No PRs, hours, tests, or mistakes are fabricated.

## Tools used
- **Antigravity (Google Deepmind coding assistant)** — used for architecture scaffolding, module implementation, automated verification commands, and generating two original AUREN studio product photographs (`public/images/auren-hero.jpg` and `public/images/auren-detail.jpg`).
- **Human review / external verification (pending)** — live MongoDB Atlas replica-set testing, live OpenRouter model verification, Playwright seeded lifecycle walkthrough, GitHub PR review, and Vercel deployment.

## Key engineering workflow
1. Inspected workspace (`ANTIGRAVITY_PROMPT.md`, `README.md`, Node `v22.18.0`, npm `11.5.2`, git `2.49.0`). Noted no assignment PDF was present in the repository root.
2. Built core libraries first: integer paise helpers (`src/lib/money.ts`), centralized RBAC (`src/lib/permissions.ts`), reusable Mongoose connection & retryable transaction helper (`src/lib/db.ts`), thin API route wrapper (`src/lib/api-handler.ts`), and MongoDB-backed rate limiting (`src/lib/rate-limit.ts`).
3. Implemented all Mongoose models with tenant-scoped compound indexes and derived `available = onHand - reserved`.
4. Built order workflow state machine (`src/modules/orders/state-machine.ts`) and transactional `transitionOrder` service with idempotency key claiming, conditional `$expr` stock guards, deterministic `productId` sorting, and append-only audit logs.
5. Built thin REST API handlers under `src/app/api/v1/**` with `runtime = "nodejs"`.
6. Built suite UI views, public AUREN showcase (`/brand`) with reduced-motion scroll reveal, `scripts/seed.ts`, Vitest unit/integration tests, Playwright smoke tests, and GitHub Actions CI.
7. Ran `npm run typecheck`, `npm run test`, `npm run lint`, and `npm run build` and fixed every reported error.

## Genuine errors caught and corrected

### 1. Order event message grammar bug (logic review)
- **What happened:** In the first draft of `src/modules/orders/service.ts`, the default order timeline note used `` `Order ${params.action}ed` ``, which produced awkward text like `"Order submited"` or `"Order approveed"`.
- **Correction:** Replaced the template string with an explicit `ACTION_PAST_TENSE` map keyed by `OrderAction`.

### 2. Strict TypeScript inference errors in `scripts/seed.ts`
- **What happened:** `tsc --noEmit` failed with 3 errors (`TS2345`, `TS7034`, `TS7005`) because `COMPANY_CONFIGS` used `as const` tuples that narrowed company B's city names incompatibly against company A's literal tuple union, and `orderEventDocs` had no explicit element type.
- **Correction:** Added an explicit `CompanyConfig` interface and typed `orderEventDocs`. Re-ran `npm run typecheck` -> exit code `0`.

### 3. Vitest v5 native binding crash on Windows npm
- **What happened:** Installing unpinned `vitest` pulled `vitest@5.1.2` (rolldown-based), which crashed on Windows with `Error: Cannot find native binding` due to npm's optional dependency bug (`npm/cli#4828`).
- **Correction:** Pinned `vitest@3.2.4` in `package.json` and `package-lock.json`. Re-ran `npm run test` -> `4 passed (4)`, `16 passed (16)`.

### 4. ESLint flat config and React purity errors
- **What happened:** `eslint-config-next@16` expects direct flat-config imports rather than legacy `FlatCompat`. After switching `eslint.config.mjs`, `eslint .` caught two `react-hooks/purity` errors in `src/modules/assistant/AssistantView.tsx` (`Date.now()` used for message IDs) and one unused `eslint-disable` directive in `src/lib/db.ts`.
- **Correction:** Updated `eslint.config.mjs` to import `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript` directly, replaced `Date.now()` IDs with a `useRef` sequence counter, and removed the unused directive. Re-ran `npm run lint` -> exit code `0` with zero warnings.

## Still to verify before submission
- Replica-set integration suite (`npm run test:integration`) against an isolated MongoDB replica set (`TEST_MONGODB_URI`).
- Demo database seeding (`ALLOW_DEMO_SEED=true npm run seed`).
- Live OpenRouter streaming + tool-calling verification with a real `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`.
- Full seeded Playwright E2E flow (`E2E_ENABLE_SEEDED_FLOW=true npm run test:e2e`) and manual viewport inspection at 375px / 768px / 1440px.
- Splitting commits into the planned feature branches/PRs (`auth-multitenancy`, `inventory`, `order-workflow`, `suite-dashboard`, `brand-website`, `ai-assistant`, `testing-deployment`), pushing to GitHub, and deploying to Vercel.
