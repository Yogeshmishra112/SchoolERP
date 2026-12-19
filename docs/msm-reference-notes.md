# MSM reference notes (how we build SchoolERP)

Studied on 15 Dec 2026 from two sibling projects:

- `C:\Users\yoges\msm-api`: NestJS 11, Fastify, TypeORM 0.3, PostgreSQL, Redis. A multi-tenant pharmacy and gym product.
- `C:\Users\yoges\medi-store-management-dashboard`: Next.js 16, Tailwind 4, shadcn (`base-nova` style on `@base-ui/react`), React Query.

SchoolERP copies MSM's **backend architecture** and **UI theme**. It does not copy MSM's domain (stock, GST, gym). Each section below says what MSM does, then what changes for a school.

---

## Part A: Backend (msm-api)

### A1. Shape

- A modular monolith: one process, with strict feature modules under `src/modules/<feature>/`.
- `src/common/` holds stateless helpers: base entities, decorators, DTOs, exceptions, guards, pipes, transformers, utils.
- `src/core/` holds stateful infrastructure: tenancy, request context, cache, documents/numbering, health, logger, metrics.
- `common/` and `core/` never import from `modules/`. A module talks to another module only through that module's exported **service**, never through its repository or entities.
- Global prefix and versioning: `/api/v1/...`. Swagger is on.

### A2. Multi-tenancy (the core idea)

**Model:** one database and one schema. Every tenant-owned row has `tenant_id uuid NOT NULL`, and `tenant_id` leads every index. Schema-per-tenant and DB-per-tenant were both rejected.

**Pieces:**

| Piece | File | Job |
|---|---|---|
| `BaseEntity` | `common/entities/base.entity.ts` | `id` (UUIDv7 from `newId()`), `createdAt`, `updatedAt`, `deletedAt` (soft delete). For platform tables. |
| `TenantBaseEntity` | `common/entities/tenant-base.entity.ts` | Adds `tenantId` and an index on `(tenantId, createdAt)`. Every tenant table extends this. The FK to `tenants` is declared in the migration, not as a relation. |
| `RequestContextMiddleware` | `common/middleware/request-context.middleware.ts` | Opens an `AsyncLocalStorage` store per request (requestId, ip, tenantId=null). |
| `RequestContextService` | `core/request-context/` | `requireTenantId()` throws if no tenant is set, so a forgotten scope fails loudly. It also carries the ambient `EntityManager` for transactions. |
| `TenantGuard` | `core/tenancy/tenant.guard.ts` | Reads the tenant from the **verified JWT** (never from the body or query) and pins it into the context. Checks tenant status: suspended, inactive or expired returns 403. A super admin needs the `x-tenant-id` header or an `@AllowCrossTenant()` route. |
| `TenantStatusService` | `core/tenancy/tenant-status.service.ts` | A narrow tenant lookup, cached 60s in Redis. |
| `TenantScopedRepository<T>` | `core/tenancy/tenant-scoped.repository.ts` | The **only** place tenant filtering lives. It merges `tenantId` into every where clause (including OR arrays), `findMany` always has a `take`, `create()` stamps tenantId, `qb(alias)` is pre-scoped, and `unscoped()` is an escape hatch that needs a comment. |
| `provideTenantRepository(Entity, TOKEN)` | `core/tenancy/tenant-repository.provider.ts` | A per-entity provider used in each module. |

**Guard order** (global `APP_GUARD`s in `app.module.ts`): Throttler → JwtAuth → Tenant → Permissions. Every route is protected unless it is marked `@Public()`.

**Rules:**

- A DTO never contains `tenantId`. `ValidationPipe({ whitelist, forbidNonWhitelisted })` rejects it.
- Another tenant's ID returns **404, not 403**, so we never confirm that a record exists.
- Cache keys always include the tenant.
- Every module gets an e2e test proving tenant B can't see tenant A's rows.
- Row-level security is deferred. The schema is RLS-ready.

### A3. Auth and RBAC

- Login is by `loginId` (citext, globally unique) plus password. Passwords are hashed with argon2id, and `passwordHash` is `select: false`.
- The access JWT lives 15 min and holds `sub`, `lid`, `rol`, `tid`, `sa`, `prm`, `mcp`. The refresh token lives 7 days, sits in an httpOnly cookie, is stored SHA-256 hashed, rotates on every refresh, and reuse revokes its whole family.
- `mustChangePassword` blocks every route except `/auth/me`, `/auth/change-password` and `/auth/logout`.
- Permissions are a `const` string array in `shared/permissions.ts` with a derived type, so typos fail to compile. That file mirrors the UI's `lib/types.ts`.
- Each role has default permissions. They're stored per user, so an owner can grant or revoke them one by one. `owner` and `super_admin` short-circuit both `PermissionsGuard` and the UI's `hasPermission()`, and the two must behave the same.
- Decorators: `@Public`, `@CurrentUser`, `@RequirePermissions` (AND), `@RequireAnyPermission` (OR), `@Roles`, `@SuperAdminOnly`, `@AllowCrossTenant`.

### A4. Data rules

- `synchronize` is never on. Every schema change is a migration (`src/database/migrations/<ts>-Name.ts`), and each one must be reversible.
- Money is `numeric(14,2)` with the `money` transformer, percentages `numeric(5,2)`. No floats.
- Timestamps are `timestamptz` in UTC. Business dates are `date`.
- IDs are UUIDv7 generated in app code.
- Anything that writes more than one row runs in `TransactionService.run()`. A nested service joins the open transaction through the request context.
- Document numbers (invoice, receipt) come from a per-tenant `document_sequences` row locked `FOR UPDATE`, never `MAX()+1`.
- Errors are domain exceptions (`EntityNotFoundException`, `BusinessRuleViolationException`, `DuplicateEntityException`). `AllExceptionsFilter` turns them into `{statusCode, code, message, details[], requestId, timestamp, path}`. 400 means bad input, 422 means a business rule said no.
- `AuditLogSubscriber` writes the audit trail. Subscribers never hold business logic.

### A5. Module anatomy (copy exactly)

```
modules/<feature>/
  <feature>.module.ts       TypeOrmModule.forFeature + provideTenantRepository
  <feature>.controller.ts   routes, Swagger, @RequirePermissions, no logic
  <feature>.service.ts      rules, transactions, cache invalidation
  <feature>.constants.ts    repository token, cache namespace
  dto/                      class-validator request DTOs + response DTOs
  entities/                 entities owned by this module
  mappers/                  entity -> response DTO (never return entities)
  *.spec.ts                 unit tests
```

The reference implementation is `modules/racks/`: list with search, cursor pagination and cache; create with a uniqueness check; update, status change and soft remove.

### A6. What changes for SchoolERP

| MSM | SchoolERP |
|---|---|
| Tenant = store. `users.tenant_id` gives **one tenant per user**. | Tenant = **school**. A user is global and joins schools through **`school_memberships`** (userId, schoolId, role, permissions, status, plus an optional staffId link). One login, many schools. |
| The token carries `tid` at login. | Login returns an identity token with no school. `GET /me/schools` lists memberships (the "Select institute" screen). `POST /auth/select-school` issues an access token with `tid=schoolId` and that membership's role and permissions. Switching school means calling select-school again. |
| No second scope. | A second scope, the **academic session**. Session-owned tables (students' class enrolment, fees, attendance, exams, homework, timetable) extend `SessionBaseEntity` (`tenantId` + `sessionId`). The active session comes from an `x-session-id` header, which a `SessionGuard` validates against the tenant. With no header, the school's active session is used. A `SessionScopedRepository` adds `sessionId` the same way `TenantScopedRepository` adds `tenantId`. School-wide masters (departments, fee types, previous schools, routes, staff) stay tenant-only. |
| An expired subscription returns 403 for every request. | **Billing never blocks work** (CONTEXT.md "better" list). Subscription status is returned on `/me` and shown as a banner and chip. The guard blocks only `suspended` and `inactive`. |
| Roles: owner, manager, pharmacist… | Roles: `admin` (full, short-circuits like owner), plus staff primary roles `principal`, `teacher`, `receptionist`, `accountant`, `hr`, `other_staff`. The permission catalogue is built from the sidebar modules. Access Control screens edit per-staff permissions, the role map, and the school permission set. |
| Login by loginId. | Login by **email or mobile** plus password (spec §1). Both citext and unique. |
| Super admin = the MSM platform. | Super admin = the SchoolERP vendor (receives Tickets, manages schools and plans). Demo UI at `/super-admin` (login starting with `superadmin`); data in `school-ui/src/lib/platform/store.ts`. |

---

## Part B: UI (medi-store-management-dashboard)

### B1. Stack

- Next 16 App Router, React 19, Tailwind 4 (`@tailwindcss/postcss`), `tw-animate-css`, `shadcn/tailwind.css`.
- shadcn `base-nova` style, built on **`@base-ui/react`** (not Radix), with `lucide-react` icons.
- `next-themes` (class attribute, system default), `sonner` toasts, `@tanstack/react-query`, `recharts`, `date-fns`, `react-hook-form` and `zod`, `cmdk` for the command palette.
- Fonts: Geist and Geist Mono via `next/font/google`.

### B2. Theme: "liquid glass", system blue

- `app/globals.css` sets **oklch** tokens on `:root` and `.dark`:
  - primary `oklch(0.55 0.19 255)` (dark: `0.7 0.16 255`)
  - success, warning and info tones
  - chart-1 to chart-5
  - sidebar tokens
  - `--radius: 1rem`
- The body has a fixed **mesh gradient** background (three radial gradients from `--mesh-1/2/3`).
- Utilities:
  - `.glass`: translucent, `blur(24px) saturate(160%)`, inset highlight and soft shadow
  - `.glass-strong`
  - `.glass-panel`
  - `.page-enter`: a 0.35s fade-up on every page
- Recharts tooltip, axis and grid styles are overridden to follow the tokens.
- We copy the tokens and utilities as they are. The MSM-only blocks (GOGO mascot animations, gym invoice print, Ribhava login) are left out.

### B3. Shell (`components/layout/`)

- `AppShell`: a fixed `w-64` sidebar (`bg-sidebar/80 backdrop-blur-2xl`, border-right) with three parts: brand at the top, scrolling nav in the middle, footer at the bottom. Content sits at `lg:pl-64`, `<main>` has `max-w-7xl` plus `page-enter`, and mobile uses a sheet or a bottom nav.
- `SidebarNav`: groups are collapsible with a chevron and an icon. Children are indented with a left border. The active item is `bg-sidebar-accent`, and the longest matching sibling wins. It filters by `hasPermission`.
- `AppHeader`: sticky `h-14`, `bg-background/55 backdrop-blur-2xl`, holding global search, notifications, theme toggle and logout.
- `SidebarFooter`: avatar, name and a dropdown (Profile, Settings, Logout).
- Navigation config lives in `lib/navigation.ts` as `NavGroup { title, icon, href? | items[] , permission? }`.

### B4. Shared components (`components/shared/`)

- `PageHeader`: title, description, actions on the right.
- `GlassPanel`.
- `StatCard`: label, value, tinted icon chip, optional link.
- `DataTable<T>`:
  - columns `{id, header, cell, align, sortValue, hideOnMobile}`
  - client sort and paging
  - skeleton, empty and error states
  - mobile card layout
- `StatusBadge` with tones (success, warning, danger, info, neutral), plus domain badges.
- `EmptyState`, `ErrorState`, `ConfirmDialog`, `FormSelect`, `ThemeToggle`, `ModulePlaceholder`.
- The UI kit in `components/ui/` is: alert-dialog, avatar, badge, button, card, checkbox, command, dialog, dropdown-menu, input(-group), label, popover, radio-group, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, tooltip.

### B5. Data layer (keeps the backend swap cheap)

From `docs/ui-data-layer-structure.md`:

- Each module gets three things:
  - `lib/api/<module>.ts` (HTTP only)
  - `lib/queries/<module>.ts` (React Query hooks plus query keys)
  - `lib/types/<module>.ts`
- **Pages call hooks only**, never fetch.
- During the demo, hooks read from `lib/mock/*` (an in-memory store with simulated latency). When a backend module lands, only the hook's `queryFn` changes from mock to api.
- `AuthProvider` exposes `user`, `login`, `logout` and `hasPermission`. `AuthGate` protects the route groups.

### B6. Page pattern (example: `app/(store)/masters/racks/page.tsx`)

`PageHeader` with actions → a search input in a `GlassPanel` → an inline or dialog form → `DataTable` with memoised columns → sonner toasts on save.

### B7. What changes for SchoolERP

- The sidebar gets **group headings** (Overview, Admissions & Students, Operations, Finance, Academics, Administration, Tools) above the collapsible modules, because the spec groups them that way.
- **Sidebar brand becomes a school switcher**: school name, address and current session, with a collapse control.
- **Header** gets: Ctrl+K search (Students, Staff and Pages tabs; Active or All sessions), session switcher, subscription chip, Tickets, Support, Settings, theme.
- `DataTable` gains the spec's list toolbar: Filter, Export, column show/hide, density, page-size select and numbered pagination.
- Branding is SchoolERP. No MSM, GOGO or Ribhava names, and no Ekalsutra names.
