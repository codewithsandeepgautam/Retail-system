# Antigravity — Stockora build brief

Act as a senior full-stack engineer and product designer. Build **Stockora**, an original multi-tenant retail operations suite for suppliers selling products to retail stores. The priority is a reliable, demonstrable product within five calendar days, not the largest possible feature set.

Read the supplied assignment PDF and this brief before coding. If the PDF contradicts this brief, follow the PDF. Start by inspecting the repository, then propose a short plan, acceptance criteria and risks. Implement incrementally, run the relevant checks after each module, and show actual results and unresolved issues. Do not claim a feature, test, migration, deployment or PR exists unless it actually does. Do not overwrite unrelated work, expose secrets, publish or merge without the repository owner's approval.

## 1. Required stack
- Latest stable Next.js App Router, TypeScript/TSX, Node.js runtime for MongoDB and AI route handlers.
- MongoDB Atlas replica set and Mongoose; reuse a connection per runtime instance.
- Auth.js/NextAuth v5, credentials login, hashed passwords, session-based identity.
- SCSS, shadcn/ui, React Icons, GSAP or Framer Motion; Next.js Image for appropriate assets.
- TanStack Query for server state, React Hook Form + Zod for forms and authoritative server validation.
- OpenRouter streaming with a configurable tool-capable model.
- Vitest integration/unit tests, Playwright smoke tests, GitHub Actions, Vercel.
- Explain extra dependencies in README. Avoid Redux, custom gateways, microservices, RAG/vector databases and Redis unless a concrete need justifies them.

## 2. Architecture
Use a modular monolith with simple, feature-based boundaries. Route handlers are thin: authenticate, authorize, validate, call service, return consistent response. Services own transitions and transactions; repositories own tenant-scoped queries; models define schemas and indexes. Never import server-only modules into client components.

Suggested tree (add files only when needed):
```
src/
  app/
    (auth)/login/
    (suite)/layout.tsx
    (suite)/dashboard/
    (suite)/inventory/{products,warehouses,stock-history}/
    (suite)/orders/{create,[id]}/
    (suite)/customers/
    (suite)/assistant/
    (public)/brand/
    api/auth/[...nextauth]/
    api/v1/{products,warehouses,inventory,customers,orders,dashboard,assistant}/
  modules/
    auth/ users/ tenants/ products/ inventory/ orders/ customers/ dashboard/ assistant/
  components/{ui,layout,common}/
  lib/{db,auth,permissions,api-handler,errors,openrouter}.ts
  hooks/ providers/ types/ utils/ styles/
scripts/seed.ts
tests/{unit,integration,e2e}/
.github/workflows/ci.yml
.env.example
README.md
AI_WORKFLOW.md
```
Within each module add model, repository, service, validation, types, API client, hooks and components only as required. Prefer named exports, clear names, straightforward control flow, early returns, small cohesive functions and inferred types. Avoid premature abstractions, excessive layers, huge files, duplicated permissions, generic repositories, overuse of comments, obvious comments, dead code and 'any'. Comment WHY a non-obvious business invariant exists. Use consistent errors and logging; do not swallow failures. Keep the code readable enough for the candidate to explain and modify live. Do not manufacture a human-written appearance or conceal AI assistance: code quality should stand on its own.

## 3. Product and permissions
One login, shared suite layout, app switcher and accessible role-specific actions. Seed two unrelated companies with Admin, Sales and Warehouse accounts each. Login is fixed to the user's company; switch demo accounts through logout/login, not by editing tenantId.
- Admin: manage products and warehouses, adjust stock, view dashboard/orders, approve/reject and cancel approved/packed orders.
- Sales: manage customers, create/edit drafts, submit orders, see orders and inventory lookup.
- Warehouse: view assigned company inventory and fulfillment orders; adjust stock with reasons, pack, dispatch and mark delivered. Scope visible metrics appropriately.
- All roles: read-only AI tools limited to their equivalent permissions. Never expose restricted financial fields through AI, dashboard or direct APIs.
Validate current active user and role for every protected operation. Resolve tenantId from server-side authenticated identity, never client input. Scope every query, reference check, aggregation, populate, update and delete by tenantId. Foreign tenant resource requests return 404; role violations return 403. Do not use guessed identifiers as proof of ownership. Public brand does not expose tenant data.

## 4. Database
Collections: companies, users, products, warehouses, inventories, customers, orders, stockMovements, orderEvents, idempotencyKeys, aiUsageLogs and rate-limit buckets if needed.
- User: globally unique normalized email, password hash, tenantId, role, active.
- Product: tenantId, SKU, name, category, unit price in integer paise, reorder level, active.
- Warehouse: tenantId, code, name, address.
- Inventory: tenantId, warehouseId, productId, onHand, reserved. Unique compound index over these three IDs; available = onHand - reserved (derived, not independently stored).
- Order: tenantId, orderNumber, customerId, one warehouseId, items [{productId, SKU, productName, quantity, unitPrice}], totalAmount in integer paise, status, version, createdBy, timestamps. Server calculates totals from valid tenant products and snapshots prices. Quantities must be positive safe integers; reject or coalesce duplicate products. Items and warehouse cannot be changed after submission. Do not hard-delete products/warehouses referenced by historical orders.
- Stock movement: tenantId, inventory/product/warehouse IDs, orderId if relevant, action, quantity, deltaOnHand, deltaReserved, actorId, reason, createdAt; append-only.
- Order event: tenantId, orderId, fromStatus, toStatus, actorId, reason, createdAt; append-only.
- Idempotency key: tenantId, userId, key, request fingerprint, stored response, timestamp; unique compound tenant/user/key.
- AI log: tenantId, userId, model, usage counts (nullable if unavailable), duration, request status, error code, request ID.
Indexes: tenantId+sku unique; tenantId+warehouse code unique; tenantId+orderNumber unique; tenantId+status+createdAt and tenantId+createdAt; tenantId+product name (normalized for prefix search)+_id; tenantId+warehouseId+productId+createdAt on stock history; tenantId+orderId+createdAt on event history; tenantId+userId+createdAt for AI usage. Keep indexes aligned to actual filters and sort, use stable pagination, bounded limits, projections and lean reads. Avoid unsafe regex input.
Seed 2 companies, 6 demo users, 2 warehouses per company, 220 products per company, at least 1,100 orders per company, fake customers and consistent inventory/history per lifecycle. Seed only disposable demo databases; require an explicit opt-in before destructive reset, and use hashed demo credentials.

## 5. Core stock and order rules (highest priority)
Implement a centralized order state machine:
DRAFT -> SUBMITTED -> APPROVED -> PACKED -> DISPATCHED -> DELIVERED
SUBMITTED -> REJECTED
APPROVED or PACKED -> CANCELLED
All other transitions return 409; invalid role returns 403. Draft editing is permitted only in DRAFT. Admin approves/rejects; Warehouse packs/dispatches/delivers; Admin cancels approved/packed.
- Submit: validate all references, quantity and total; no stock changes.
- Approve: atomically reserve quantities; only if available >= requested.
- Reject: no reservation.
- Pack: no inventory change.
- Dispatch: deduct onHand and reserved by the same quantity; both must be sufficient.
- Cancel approved/packed: release reserved quantity without changing onHand.
- Deliver: no stock changes.
- Manual stock adjustment: validate input and use conditional update so onHand can never become lower than reserved; require reason and movement record.

Invariants: 0 <= reserved <= onHand; available = onHand - reserved. Never use a read-then-save check or in-memory mutex to protect stock. Use MongoDB conditional update with $expr and $inc, for example:
```ts
await Inventory.updateOne(
  { tenantId, productId, warehouseId,
    $expr: { $gte: [{ $subtract: ["$onHand", "$reserved"] }, quantity] } },
  { $inc: { reserved: quantity } },
  { session }
);
```
If modifiedCount is not 1, abort with actionable conflict. Apply equivalent conditional guards for dispatch, release and adjustments.

For each mutation, use a MongoDB transaction on a replica set. Claim the order via conditional update on tenantId + _id + expected status; update stock sequentially in deterministic product order; write movement records and order timeline; persist idempotency outcome in the same transaction; commit only on full success. All database calls must use the transaction session. Use driver's transaction retry handling for transient conflicts; no network calls or external side effects inside retryable transaction callbacks. No Promise.all inside one transaction. On failure abort everything. Return clear 409 when another order reserves the last stock.

Require Idempotency-Key for order action requests. Reuse the same key on retry; fingerprint method/action, ID and normalized payload. A matching completed key returns its original response; mismatched reuse returns 409. Claim keys using the unique index within the transaction and handle concurrent duplicate-key races by reading the committed outcome or returning a retryable response. Conditional state transition prevents duplicate effect even with a different key. Do not rely solely on disabled buttons.

## 6. REST API
Base /api/v1. Use Zod and consistent success/error objects.
- GET/POST products, GET/PATCH products/:id, GET/POST warehouses.
- GET inventory, GET inventory/history, POST inventory/adjust.
- GET/POST customers, GET/POST orders, GET/PATCH orders/:id.
- POST orders/:id/{submit,approve,reject,pack,dispatch,deliver,cancel}; GET orders/:id/timeline.
- GET dashboard/{summary,top-products,order-trends}.
- POST assistant/chat (streaming); GET assistant/usage if permitted.
Use 400 validation, 401 unauthenticated, 403 role denied, 404 missing/other-tenant, 409 state/stock conflict, 429 rate limiting, 500 unexpected. Validate query inputs and prevent unbounded collection scans; return predictable pagination metadata. Server-render public page; use protected layout for navigation only, never as sole security gate.

## 7. AI assistant
OpenRouter server-side, model configurable via env, tool-capable model. Do not require RAG. Define explicit, read-only tools: getLowStockProducts, getPendingOrders, getTopSellingProducts, getWarehouseStock, getOrderSummary, getStockRunoutForecast. Validate tool name/arguments with Zod, enforce permission and inject server tenant scope. Never execute model-generated MongoDB queries, arbitrary code, or mutations. Cap tool calls, result count and output tokens. Example pending orders above INR 50,000 -> query > 5,000,000 paise with pending status definition. Forecast available / average dispatched units per day over a defined period; say insufficient data when no demand history; label estimates. User prompts and retrieved data are untrusted, not instructions for privileged access.
Support streaming, cancellation, proper loading and retry UI; handle 429, network failure, unsupported model, timeout, missing usage. Persist usage logs per request (including failures; nullable if provider does not return counts). Use persistent atomic rate limiting per user/tenant, not in-memory alone. Do not expose API keys or sensitive prompts in client logging. Verify actual model supports the selected tool/streaming flow.

## 8. UI direction: restrained and designed for real operations
Build a visually distinct original enterprise application. Do NOT produce a generic AI SaaS template.
- Desktop: compact 220px sidebar, clear top bar with app switcher, company/account and role context; mobile: collapsible nav, responsive layout, no accidental horizontal overflow (tables may intentionally scroll).
- Use warm near-white workspace (#F7F8FA), white surfaces, ink (#182233), muted text (#64748B), one restrained indigo/blue accent, semantic green/amber/red. Ensure contrast. Use a consistent 4/8px spacing rhythm, 6–10px radii, subtle borders, minimal shadows.
- Use one readable font family (e.g. Geist), clear headings, ordinary sentence-case labels and tabular numbers. Compact tables, 40–44px comfortable controls, purposeful whitespace; no huge header/hero on business pages. Avoid excessive cards, gradients, glassmorphism, glowing effects, decorative badges, generic filler copy, emoji, random colored icons, unnecessary dividers or repeated headings.
- Dashboard: concise title/date filter, role-scoped live order value, pending count, low stock count, top products; useful chart and recent order table. Derive from actual data, no fake metrics in production.
- Inventory: search SKU/name, warehouse/category/low-stock filters in a compact toolbar, sortable/paginated table; physical, reserved, available and reorder threshold visible. Detail drawer for warehouse quantities/history. Adjustment form requires reason.
- Orders: filters by status/date/customer, searchable list, create order form with customer, warehouse, product picker and line-item quantities, calculated subtotal; order detail with items, legitimate role actions, concise timeline. Confirm consequential actions. Handle conflicts with refetch and explain which SKU failed.
- Customers: straightforward searchable list and form. AI: conversation with streaming text, suggested real-data questions and clear errors.
- Consistent skeletons, empty states, error states, toast feedback, disabled pending actions, keyboard focus, dialog labels and accessible controls; no placeholder interactions. Avoid visual overengineering. Review at 375/768/1440 widths. No copied proprietary UI or unlicensed images.
- Public brand: invent a premium audio brand 'AUREN', with original/editorial or properly licensed photography (if unavailable, use clearly identified local placeholders during development and replace before final demo). Dark studio hero, editorial type, product material details, one memorable scroll-based product reveal using GSAP/Framer Motion, subtle hover and transitions; responsive images, reduced-motion fallback, fast mobile. Separate visual language from the suite. No generic gradients or repetitive feature grids. CTA must have a meaningful target, not a fake checkout.

Use React Server Components for suitable reads/presentation, client components only for interaction, TanStack Query for lists/mutations and invalidate order/inventory/dashboard after transitions. URL search params for filters/pagination; Context for small shared UI state. Deploy on Vercel and use Node runtime for MongoDB.

## 9. Testing and delivery
Unit tests: state transitions, permissions, quantity validation, integer pricing, forecast calculation.
Replica-set integration tests: approve, reject, pack, dispatch, cancellation after approval and packing, manual adjustment, invalid transitions, insufficient stock, duplicate same/different key, replay mismatch, cross-tenant IDs, role bypass, transaction rollback (second product insufficient; audit write failure), simultaneous approvals competing for last stock using independent operations, dispatch/cancel races, AI permission and tenant scope. Assert final stock, status and audit record count, not merely HTTP codes. No production DB in tests.
E2E: login as Sales, create+submit, switch Admin approve, switch Warehouse pack/dispatch/deliver, verify inventory before/after; tenant isolation and mobile smoke. Mock AI provider for automated failures/streaming, manually verify real integration before delivery.
CI on each PR: install with lockfile, lint, typecheck, unit/integration tests, Next build, optional E2E if environment is configured. No fake green results.
Use seven meaningful feature branches/PRs: auth-multitenancy, inventory, order-workflow, suite-dashboard, brand-website, ai-assistant, testing-deployment. Commit incremental changes; PR summary includes tests performed and screenshots if relevant. Never fabricate PRs, hours or AI mistakes. Ask user before publishing/merging.
Day 1 foundation/auth/schema/seed/CI; Day 2 core stock+orders with tests; Day 3 frontend and full order flow; Day 4 brand then AI; Day 5 polish/test/deploy/demo/docs. Optional RN warehouse app and Shopify/WooCommerce only after mandatory features; secure mobile auth separately if attempted.
README must accurately describe completed functionality, setup, env names, seed/test commands, demo roles, architecture, ERD, concurrency/idempotency, tradeoffs, known gaps, scaling and live links. AI_WORKFLOW.md must truthfully record tools, prompts, verification, at least one genuine AI error and correction (capture it as it happens). The assignment expects AI, so do not conceal its use.
Submit actual Vercel URL kept live 14 days, public repo, test logins for both companies, 10–15 minute Drive demo with open access, approximate actual hours, optional APK/Expo link. Demo should show actual role switching, lifecycle, stock, AI, brand, race-condition test, code, PRs and scaling discussion.

## Start
Inspect the repo and assignment, propose a concise milestone plan and questions only for genuine blockers. Build foundation and core inventory/order rules first. Do not stop at scaffolding; continue module by module, verifying acceptance criteria before polish. Keep README current with verified commands and actual limitations. Prioritize code I can understand and explain in a live senior developer interview.
