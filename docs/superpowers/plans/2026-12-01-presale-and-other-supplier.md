# „სხვა მომწოდებელი“ and presale accounts — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a catch-all supplier in every store, and a `presale` role limited to chosen ობიექტები with its own cash book and a transfer to the main book.

**Architecture:** access is decided in `src/server/auth/dal.ts` (default-deny for presale) and `src/server/auth/scope.ts` (SQL condition on `customers.id`); list queries take that condition, single-record pages and actions assert it. Money reuses the multi-book cash model: a book with `owner_user_id` belongs to a presale user.

**Tech Stack:** Next.js 16, Drizzle + Postgres, vitest (integration tests against `TEST_DATABASE_URL`).

**Spec:** `docs/superpowers/specs/2026-12-01-presale-and-other-supplier-design.md`

## Global Constraints

- Money is exact (`@/lib/money`), balances are never stored.
- Every write goes through a service inside a transaction and writes `audit()`.
- UI text Georgian; code and docs English.
- Migration is additive only; production data rows are not changed except the new supplier rows.
- Never run tests or the dev server against `.env.local` (production) — use `127.0.0.1:55432`.

## Review Focus

- A presale user opening another ობიექტი's URL, operation or order by id → 404 / refused.
- A presale user calling an action that is not in the allowed list → refused.
- Editing a presale operation by a super admin keeps the cash entry in the presale book.
- Transfer larger than the presale balance → refused, nothing written.
- Changing a user from presale to regular: their old book stays, new payments go to the main book.

---

### Task 1: Schema and migration `0010`

**Files:** `src/server/db/schema/{_shared,auth,catalog,finance}.ts`, `drizzle/0010_*.sql`

- [ ] `user_role` += `presale`; `finance_entry_kind` += `transfer`.
- [ ] `customers.created_by_id` → users (set null); `finance_accounts.owner_user_id` → users (set null), unique `(store_id, owner_user_id)` where not null.
- [ ] table `user_customers(user_id, customer_id, created_at)`, PK both, cascade, RLS on.
- [ ] `npm run db:generate`, then append: insert „სხვა მომწოდებელი“ (`is_returns`) for every store without one.
- [ ] Apply to the local database.

### Task 2: „სხვა მომწოდებელი“

**Files:** `src/features/catalog/service.ts` (constant `OTHER_SUPPLIER`), `src/features/admin/service.ts` (`createStore`), integration test.

- [ ] Test: a new store has a supplier „სხვა მომწოდებელი“ with `isReturns = true`.

### Task 3: Access layer

**Files:** `src/server/auth/{session,dal,scope}.ts`, `src/features/sales/service.ts` (`Actor.presale?`)

**Produces:**
- `requireStore(id)` — 404 for presale; `requireSalesStore(id)` — allows presale.
- `authorizeStore(id, { superAdminOnly?, presale? })` — refuses presale unless `presale: true`; `actor.presale`.
- `customerScope(user): SQL | undefined`, `requireCustomerVisible(user, customerId)` (404), `assertCustomerAccess / assertDeliveryAccess / assertOrderAccess(user, storeId, id)` (ActionError).

### Task 4: Scoped sales pages and actions

- [ ] List queries (`listCustomers`, `countCustomers`, `listOperations`, `listOrders`, `listCustomerOptionsWithDebt`, `listCustomerFilterOptions`, search) take the scope.
- [ ] Allowed pages switch to `requireSalesStore` and check single records; allowed actions pass `presale: true` and assert.
- [ ] `createCustomer` records `createdById` and grants the creator when presale; list and detail show „დაამატა“.
- [ ] Tests: scope hides other customers; assert helpers refuse.

### Task 5: Presale cash book and transfer

**Files:** `src/server/db/helpers.ts` (`cashAccountId(tx, storeId, userId)`), `src/features/sales/service.ts`, `src/features/finance/{service,queries,actions}.ts`, finance page and components.

- [ ] Tests: presale payment lands in the presale book; super admin edit keeps it there; transfer moves the amount; over-balance transfer refused.

### Task 6: Admin form, menu, overview

- [ ] User form: role „პრისეილი“, ობიექტები picker per chosen store; `createUser/updateUser` save `user_customers` and create the books.
- [ ] Sidebar, command palette and overview for presale.

### Task 7: Verify

- [ ] `npm run lint && npm run typecheck && TEST_DATABASE_URL=… npm test && npm run build`
- [ ] Browser walk-through on the local database as super admin and as presale.
- [ ] Update `docs/business-logic.md`, `docs/database.md`, `docs/architecture.md`.
