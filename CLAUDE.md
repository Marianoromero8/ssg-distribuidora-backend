# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Stack

TypeScript · Node.js · Express · PostgreSQL · Sequelize ORM

## Commands

```bash
npm run dev          # Start dev server with hot reload (ts-node-dev)
npm run build        # Compile TypeScript to dist/
npm start            # Run compiled output

npm run lint         # ESLint check (eslint src)
npm run lint:fix     # ESLint auto-fix
npm run format       # Prettier format src/

npm run db:migrate   # Run pending migrations
npm run db:migrate:undo  # Rollback last migration
npm run db:seed      # Run all seeders

npm test             # Run all tests
npm run test:watch   # Watch mode
```

> The PostToolUse hook runs Prettier + ESLint fix automatically on every file Claude writes or edits. Config: `eslint.config.js` (flat config, ESLint 10), `.prettierrc` (single quotes).

## Architecture

Strict **Controller → Service → Repository** layering:
- **Controller**: HTTP only — parse request, call service, return response. No business logic.
- **Service**: All business logic, throws domain errors, orchestrates repositories.
- **Repository**: Only layer that touches Sequelize models.

## Folder structure

Layer-based organization under `src/`:

```
src/
├── models/       Sequelize model definitions (one file per entity)
├── repositories/ DB queries only, one class per model
├── services/     Business logic, orchestrates repositories
├── controllers/  HTTP request/response, no business logic
├── routes/       Route definitions + middleware wiring
├── types/        Zod schemas and DTO types (one file per feature)
├── middlewares/  authenticate, authorize, validate, errorHandler
├── shared/       errors/, utils/, enums
├── config/       env.ts, database.ts
└── database/     associations.ts, migrations/, seeders/
```

Current features: `auth`, `users`, `brands`, `products`, `promotions`

## Key files

- `src/config/env.ts` — Zod-validated env vars. App exits immediately if any required var is missing.
- `src/config/database.ts` — Sequelize instance.
- `src/database/associations.ts` — All model associations defined in one place (avoids circular imports). Must be called before DB connect.
- `src/server.ts` — Entry point: registers associations → connects DB → starts Express.
- `src/app.ts` — Express setup: middleware chain, route mounting, global error handler.

## Error handling

All errors extend `AppError` (in `src/shared/errors/`). Throw them from services; the global `errorHandler` middleware catches everything and returns:
```json
{ "status": "error", "statusCode": 404, "message": "Product not found" }
```
`express-async-errors` is imported at the top of `app.ts` so async controller errors propagate automatically — no try/catch needed in controllers.

## Auth & roles

- `authenticate` middleware: verifies the JWT, then **reads the user's current `role` and `isActive` from the DB on every request** and attaches `req.user = { id, email, role }`. The role inside the token is ignored, so a role change or a deactivation applies immediately (tokens last weeks).
- `authorize(...roles)` middleware factory: guards routes by role.
- Roles (`src/shared/types/enums.ts`): `ADMIN`, `SELLER` (vendedor), `DRIVER` (repartidor), `CLIENT`. `EMPLOYEE` was split into SELLER/DRIVER on 2026-12-21: `UserRepository.migrateEmployeeRole()` turns old EMPLOYEE rows into SELLER at boot. `'EMPLOYEE'` still exists in the Postgres enum type (sync only adds enum values, never drops them) but nothing uses it.
- Staff rules live in `src/shared/utils/roles.ts`: a SELLER only figures as seller and a DRIVER only as driver in the weekly grid (`SCHEDULE_TYPES_BY_ROLE`); an ADMIN can be either. Only ADMIN/SELLER can be a customer's habitual seller or own a number range (`canSell`).
- SELLER: reads products (no cost), brands and barrios; sees **only his own customers** (`CustomerService` scopes by `sellerId`; another seller's customer answers 404 and duplicate matches hide its name); customers he creates are assigned to him. DRIVER: only `/users/me` and `/users/me/schedule` (zones + their barrios). Brands and promotions writes: ADMIN only.
- Changing a role (`UserService.updateRole`): nobody changes their own role; a seller with customers or ranges can't stop being a seller (409); SELLER ↔ DRIVER converts the grid rows to the new function.
- `GET /users/me` and `GET /users/me/schedule` are self-service routes (any authenticated role) registered in `user.routes.ts` before the router-wide `authorize(Role.ADMIN)` gate — everything else under `/users` is ADMIN-only.
- Read endpoints on products/brands/promotions are public. Writes require auth.
- Delete operations require `ADMIN` only.

## Data model

**Products** match the frontend's shape: `productName`, `presentation` (e.g. "Caja x 5kg"), `category` (congelados/refrigerados/secos), `subcategory`, `imageUrl`, `brandId`.

**Brands** are a separate entity — products belong to a brand.

**Promotions** belong to a product with `discountType` (PERCENTAGE | FIXED), `discountValue`, `startsAt`, `endsAt`.

All entities use UUID primary keys and soft-delete via `isActive` boolean.

## Stock

`products.stock` is the single stock of the business (distribuidora + future channels). **Never write it directly** — every change goes through `StockService` (`src/services/stock.service.ts`):
- `applyMovements(lines, ctx, t?)` — signed quantities (negative = discount). Locks rows with `SELECT ... FOR UPDATE` ordered by id (prevents deadlocks), rejects with 409 if any line would go negative (no line is applied), and writes one `stock_movements` row per product (immutable audit ledger).
- `setStock(productId, newStock, ctx, t?)` — absolute value (inventory count); no movement if unchanged.
- Pass the caller's transaction `t` so an order and its stock movements commit/roll back together.
- Endpoints (ADMIN-only): `GET /api/v1/stock/movements`, `POST /api/v1/stock/shrinkage`, `POST /api/v1/stock/adjustments`.

Punto Fiesta still uses its own `pf_products.stock` (legacy, separate locking in `pfOrder.repository.ts`) until it is linked to `products`.

## Product codes

`products.code`: 4 digits (`0001`…`9999`), unique (`products_code_unique`). Auto-assigned on create as the highest code + 1 unless one is sent; editable (409 if another product has it, naming that product). All code assignment runs under a Postgres advisory transaction lock (`ProductRepository.lockCodes`), so concurrent creates/edits never collide. `backfillCodes()` at boot gives a code to every product without one (creation order) and fills `sales_order_items.productCode`, which keeps a **copy** of the code taken when the line was loaded (like `productName`), so printed boletas show the code the order had. The column is nullable in the DB only so `sync({ alter })` can add it.

## Prices

Each product has two hand-entered list prices, `priceGastronomicos` and `priceMercados` (a customer's `priceList` picks one), plus an optional `costPrice`:
- `costPrice` is ADMIN-only: `ProductRepository` excludes it from every query unless asked (`includeCost`), so public endpoints and EMPLOYEE never get it.
- The old `price` column is kept as a legacy mirror of `priceGastronomicos` (written by `ProductService`, not accepted by the API).
- Every price change is logged in `product_price_changes` (field, old → new, user) inside the same transaction, with a row lock on the product so concurrent edits chain correctly. `GET /api/v1/products/:id/price-history` (ADMIN).
- The list price columns are nullable in the DB only so `sync({ alter })` can add them; `backfillPriceLists()` at boot copies `price` into any missing one.

## Sales orders

`sales_orders` + `sales_order_items` (`/api/v1/sales-orders`, ADMIN and SELLER; DRIVER 403). `SalesOrderService`:
- Price comes from the customer's list (`priceGastronomicos`/`priceMercados`) and is **frozen** in the line (`unitPrice`); editing keeps the frozen price of existing lines, new lines take the current price. A product without price in that list (0/null) or disabled (`available=false`) can't be sold (400).
- Per-line `discountPercent` (0–100, 2 decimals). Money is computed in integer cents (`lineTotal`, `subtotal`, `discountTotal`, `total`).
- Stock goes through `StockService` in the same transaction (SALE / SALE_CANCEL, `referenceType: 'SALES_ORDER'`): insufficient stock rejects the whole order (409). Edits apply only the quantity difference; cancel returns everything.
- `deliveryDate` (DATEONLY) defaults to tomorrow in Argentina time, Sunday → Monday (`shared/utils/argentinaDate.ts`). Only ADMIN can set/change it (today or later, never Sunday).
- Status: PENDING (editable/cancelable) → PRINTED (set by order printing, then 409 on edit/cancel) / CANCELLED. Edits and cancels lock the order row.
- SELLER: only his customers' and his own orders (others 404), orders always in his name, can't move the date. ADMIN: any seller (`canSell`), default = customer's habitual seller, or himself if none.
- `orderNumber` from a Postgres sequence, assigned **explicitly** with `nextval()` in `SalesOrderService.create` (do not rely on the column DEFAULT: `sync({ alter })` drops it on every boot until `bootstrapOrderNumberSequence()` restores it). `GET /meta` (today + default delivery date), `GET /summary` (count/total per seller, for tabs).
- **Pesables** (`products.isWeighable`): list price is **per kg**, orders ask for whole **pieces** (stock in pieces). There is **no weight estimate** (decided 2026-12-21: weights vary too much per piece) — each line copies `isWeighable`, its `lineTotal` is **0 until the real `weightKg` is loaded**, and `sales_orders.weightPending` marks an order whose total still lacks pesables. Changing the pieces of a weighed line clears the weight. The driver weighs and passes the weights to the office (an ADMIN) who loads them. ADMIN: `GET /sales-orders/weighables?deliveryDate=` (pesables sheet of the day) and `PUT /sales-orders/weights` (load/clear weights; only PENDING orders; recalculates the lines and order totals under the order row lock).

## Validation

Use `validate(zodSchema)` middleware in routes. Schemas live in `*.types.ts` and wrap `{ body, params, query }`. Example:
```ts
router.post('/', authenticate, authorize(Role.ADMIN), validate(createProductSchema), ctrl.create.bind(ctrl));
```

`validate()` reassigns `req.body`, `req.query`, and `req.params` from the parsed/coerced Zod output (fixed 2026-07-22 — it used to silently drop `query`/`params`). When adding a `query: z.object({...})` block, always add `.passthrough()` to it, otherwise pagination params (`page`/`limit`, read directly off `req.query` by `shared/utils/pagination.ts`) get stripped since Zod's default `.object()` mode removes unrecognized keys.

## API prefix

All routes are versioned: `/api/v1/...`

## Environment

Copy `.env.example` to `.env` and fill in values before running.
