# CLAUDE.md — NifaTech Project Knowledge

> Reference for how this project works today. Written from a full read of the
> frontend source and the live n8n workflow **"Nifa Tech"**
> (`id: QzMMa7uyhdJoSsjPVeEd4`, active) on `https://n8n.thur.dev`.

---

## 1. What this is

A **Nuxt 4 client-only storefront** for a Brazilian reseller ("NifaTech") selling
electronics/perfumes/decants. Customers log in by phone + WhatsApp code, browse a
product catalog, and **reserve** a product. Reserving notifies the customer and the
store owner over WhatsApp and marks the product unavailable.

**The entire backend lives in a single n8n workflow** — there is no `server/` dir in
this repo. The Nuxt app talks directly to n8n webhooks from the browser; n8n talks to
Supabase and to a self-hosted WAHA (WhatsApp HTTP API) instance.

```
Browser (Nuxt) ──HTTP──> n8n webhooks ──> Supabase (Postgres)
                                      └──> WAHA (WhatsApp) http://52.67.71.177:3000
```

---

## 2. Tech stack

| Layer      | Details                                                              |
|------------|---------------------------------------------------------------------|
| Framework  | Nuxt `^4.2`, Vue `^3.5`, vue-router `^4`                             |
| UI         | `@nuxt/ui` `^4.3` (Tailwind v4), `@vueuse/motion` for animations     |
| Theme      | Dark mode forced (`colorMode.preference: "dark"`); brand accent `#13f2f2` (neon cyan). `primary`/`secondary` mapped to the `neon` palette in `app.config.ts` |
| Locale     | pt-BR (all UI copy is Portuguese), BRL currency                     |
| Backend    | n8n workflow "Nifa Tech" — webhooks + Supabase + WAHA               |
| DB         | Supabase (Postgres)                                                 |
| Messaging  | WAHA (self-hosted WhatsApp API)                                      |
| Deploy     | Vercel (`vercel.json` present)                                       |

Scripts: `yarn dev`, `yarn build`, `yarn generate`, `yarn preview`. Package manager: **yarn** (`yarn.lock`).

---

## 3. Frontend structure (`app/`)

```
app/
├── app.vue, app.config.ts          # root + Nuxt UI color mapping
├── assets/css/main.css             # brand palette / fonts
├── assets/images/nifa-logo.png
├── composables/verification.ts     # auth state (cookies)
├── pages/
│   ├── index.vue                   # client: auth flow + catalog + reservation
│   └── admin.vue                   # admin: CSV product upload
├── components/
│   ├── AppHeader.vue
│   ├── AuthBackground.vue          # atmospheric login backdrop
│   ├── PhoneModal.vue              # step 1: enter phone (client + admin variants)
│   ├── CodeModal.vue               # step 2: enter 6-digit WhatsApp code
│   ├── ProductsTable.vue           # catalog table + filters + "Reservar"
│   ├── ConfirmModal.vue            # order confirmation dialog
│   ├── SuccessModal.vue / ErrorModal.vue
│   └── ConfirmOrder.vue            # ⚠️ DEAD STUB — unused, references undefined <Placeholder>
├── types/product.ts                # Product interface
└── utils/formats.ts                # currencyFormatter (BRL), formatPhone (BR)
```

### Auth state — `composables/verification.ts`
Auth is **cookie-based, client-trusted** (no session token verification on the client):
- `nifa-phoneNumber` — the logged-in client's phone (digits only)
- `nifa-isVerified` — `"true"` once the WhatsApp code is confirmed
- `nifa-admin` — the **JWT** returned by the admin login (used as Bearer for CSV upload / settings)

`isVerified()` / `setVerified()` / `logout()` are the only helpers. `index.vue` derives
the initial step during `setup()` (SSR-safe) so there's no hydration mismatch.

### Client flow — `pages/index.vue`
Step machine: `phone` → `code` → `authenticated`.
1. **PhoneModal** → `POST /nifatech/verify-phone` → advances to `code`.
2. **CodeModal** → `POST /nifatech/verify-code` (auto-submits when 6 digits filled) → sets `nifa-isVerified`, shows catalog.
3. **ProductsTable** loads catalog via `GET /nifatech/products`.
4. Clicking **Reservar** opens **ConfirmModal** → `POST /nifatech/create-order` with `{ phoneNumber, productId }`.
   - Response `ok:true` → SuccessModal + the product is filtered out of the table locally.
   - `ok:false` or throw → ErrorModal (e.g. already reserved).
   - `isOrderLoading` (in `index.vue`) is the single source of truth guarding double-submits.

### Admin flow — `pages/admin.vue`
1. **PhoneModal** with `is-admin` → `POST /nifatech/verify-phone/admin` → returns `{ token }` (JWT), stored in `nifa-admin` cookie. 3 failed attempts → redirect to `/`. **No code step for admin** — phone-number allowlist only.
2. Upload a `.csv` via `UFileUpload` → `POST /nifatech/products` (multipart, `Authorization: Bearer <nifa-admin JWT>`).

### Products table logic — `components/ProductsTable.vue`
- Fetches `GET /nifatech/products` on mount.
- **Groups by `product_name`** (trimmed + lowercased), keeping the single most expensive
  (`price_lojista`) variant per name — so duplicate imports collapse to one row.
- Category order: `APARELHO(1) → PERFUME(2) → DECANT(3)`; others last. Colored badges per category.
- Filters: free-text search (`UTable` global filter) + a category `USelect`. Pagination at 100/page.
- Columns shown: **Ação** (Reservar button), **Produto**, **Preço** (`Lojista` + optional `Lote Promocional` = `price_nt`), **Categoria**.
- Prices exposed to the client table: `price_lojista` and `price_nt`. (`price_clients`, `bought_for` exist in the type but are not rendered here.)

### Product type — `types/product.ts`
```ts
interface Product {
  id: number; category: string; product_name: string;
  price_lojista: number; price_nt: number; price_clients: number;
  bought_for: number; created_at: string;
}
```
Note: `status` (boolean availability) exists in the DB and n8n logic but is **not** in this TS interface.

---

## 4. n8n backend — workflow "Nifa Tech"

One workflow, **63 nodes**, ID `QzMMa7uyhdJoSsjPVeEd4`. Base URL: `https://n8n.thur.dev/webhook/`.
Read/modify it via the **n8n MCP** (`mcp__n8n-mcp__*`) — e.g. `n8n_get_workflow` with
`mode:"structure"` then `mode:"filtered"` for specific nodes.

> ⚠️ **THIS WORKFLOW IS LIVE IN PRODUCTION** — real clients are using it right now.
> **Never edit the "Nifa Tech" workflow directly.** Make changes in a **separate/duplicated
> n8n workflow** (staging), validate there, and **notify the user when it's ready to test**.
> Do not cut over the live workflow without explicit approval.

### Webhook endpoints

| Method | Path                          | Auth        | Purpose |
|--------|-------------------------------|-------------|---------|
| POST   | `/nifatech/verify-phone`      | none        | Client login step 1 — generate + WhatsApp a 6-digit code |
| POST   | `/nifatech/verify-code`       | none        | Client login step 2 — validate code |
| POST   | `/nifatech/verify-phone/admin`| none        | Admin login — phone allowlist, returns JWT |
| GET    | `/nifatech/products`          | none        | Catalog — products in newest import batch, `status=true` |
| POST   | `/nifatech/products`          | **JWT**     | Admin CSV upload → parse → insert into `products` |
| POST   | `/nifatech/create-order`      | none        | Reserve a product (mark unavailable + WhatsApp client & admin) |
| GET    | `/nifatech/settings`          | none        | Read `system_settings` (row id=1) |
| POST   | `/nifatech/settings`          | **JWT**     | Update `system_settings.sms_verification_enabled` |
| POST   | `/waha`                       | none        | Inbound WAHA webhook — **currently not wired to anything downstream** |

JWT-protected webhooks use the n8n **"JWT Auth account"** credential (`id: CNBhmYiVpLWcUwWG`).

### Flow: Client phone verification (`/nifatech/verify-phone`)
`Code in JavaScript` (phone → Number) → `If does not exists` → `Get code for current number`
(`verification` table by `number`) → `Data exists?`
- **No existing code** → `Gen random 6 digits` (`Math.floor(100000 + random*900000)`) →
  `Save Code + Number` (insert into `verification`) → `Send Whatsapp Message` (code to client).
- **Existing code** → `Check if 15 min has passed`: if expired, delete + regenerate; else re-send the same code.

### Flow: Client code verification (`/nifatech/verify-code`)
`Get verification by number & code` (`verification` table, match `code` + `number`) →
`If code invalid` (invalid when the fetched row has **no `created_at`**, i.e. no row matched)
→ `Response Error Invalid Code` (401) / `Response 200`.

### Flow: Admin login (`/nifatech/verify-phone/admin`)
`Get a row` (`config` table where `admin_number = phoneNumber`) → `If` admin_number exists →
respond with token (→ `nifa-admin`) / 401. **Allowlist only**, no code sent.

### Flow: Get products (`GET /nifatech/products`)
`Get Last Created Product` (order `created_at desc, id desc`, limit 1) → `Code` (grab that
row's `created_at` epoch) → `Get All Products status 1...` (`products` where `status = true`,
returnAll) → `Code1` (keep only rows whose `created_at` epoch **equals the newest batch's**).
➜ **The catalog = available (`status=true`) products from the most recent import only.** Older
imports are ignored.

### Flow: CSV import (`POST /nifatech/products`)
`Upload CSV` (JWT, binary `file`) → `Extract from File` → `Format Data` (normalize header keys:
strip accents, fix broken chars, `preço→preco`, `peça→peca`, snake_case) → `Prepare to insert
into db` (`Code` node) → `Insert Products` (Supabase `products`, autoMap) → respond.

`Prepare to insert` maps CSV columns → DB columns and parses pt-BR numbers (`"1.234,56"`→`1234.56`):
| CSV header (normalized) | DB column       |
|-------------------------|-----------------|
| `categoria`             | `category` (UPPERCASED) |
| `produto`               | `product_name`  |
| `preco_unitario_compra` | `bought_for`    |
| `preco_lojista`         | `price_lojista` |
| `preco_clientes`        | `price_clients` |
| `parceiro_nt`           | `price_nt`      |
| (generated)             | `created_at` (ISO, shared across the batch) |

Rows whose category resolves to `"Other"` are **dropped**. All rows in one upload share the same
`created_at` — that timestamp is the "batch" key the catalog query keys off of.

### Flow: Create order / reservation (`POST /nifatech/create-order`)
Body `{ phoneNumber, productId }`.
`Check if phoneNumber param exists` → `Check if productId param exists` → `Get product` (by `id`) →
`Check if product exists` → `Get Last Created Product1` → `Check if product is in the last created
batch` (product `created_at` equals newest batch) → `Check if is still available` (`status === true`):
- **Available** → `Update product status to false` → **fan-out**: `Send message for client`
  (thanks + product + price) **and** `Get admin phone number` (`config` table) → `Send message for
  admin` (new-reservation alert with client phone, product, price) → respond `ok`.
- **Unavailable / not in batch / missing** → respective error `Respond to Webhook` node.

➜ **Reserving = setting `products.status = false`.** This both hides it from the catalog and fires
**two WhatsApp messages** (client + owner). This is the core WhatsApp dependency the migration
must remove.

### Scheduled cleanup: "Clear Codes"
`scheduleTrigger` → `Get many rows` (`verification`) → `Filter all if 15min passed` (code, JS) →
`If array is not empty` → `Delete rows`. Purges verification codes older than 15 minutes.

---

## 5. Supabase tables (inferred from node configs)

| Table             | Key columns (observed)                                                                 |
|-------------------|-----------------------------------------------------------------------------------------|
| `products`        | `id`, `category`, `product_name`, `price_lojista`, `price_nt`, `price_clients`, `bought_for`, `status` (bool — `true`=available), `created_at` |
| `verification`    | `id`, `number` (phone), `code` (6-digit int), `created_at`                               |
| `config`          | `admin_number` (admin allowlist / notification target), …                               |
| `system_settings` | `id` (row `1`), `sms_verification_enabled`                                               |

Supabase credential in n8n: **"Supabase account"** (`id: PsDU0Zgg3wiHwznc`).

---

## 6. WAHA (WhatsApp) integration

- Self-hosted WAHA at **`http://52.67.71.177:3000`**, endpoint `POST /api/sendText`.
- Auth header `X-Api-Key: coxinha321`, `session: "default"`.
- `chatId` format: `55<phoneNumber>@c.us` (55 = Brazil country code, appended in the n8n nodes).
- Three send points: verification code, order confirmation (client), order alert (admin).

**Problem driving the current work:** every login and every order sends WhatsApp messages, and the
volume has caused WhatsApp to **block business numbers** for excessive API usage. See
`implementation-plan.txt` at the repo root — the goal is to remove WhatsApp from auth and order
notifications (password login + in-app "My Orders" + admin order management), and to split inventory
behavior between **resellers** (reserve immediately) and **regular customers** (deferred/soft
reservation).

---

## 7. Gotchas & known issues

- **No `CLAUDE.md` existed before this file**, despite `implementation-plan.txt` telling you to read it.
- **Secrets are hardcoded in n8n nodes** (WAHA API key, WAHA host IP). Not in this repo, but relevant.
- **Unauthenticated webhooks**: `create-order`, `verify-phone`, `verify-code`, and `verify-phone/admin`
  have no auth. `create-order` trusts client-supplied `phoneNumber`/`productId`.
- **Client-trusted auth**: `nifa-isVerified` is just a cookie the browser sets after a 200; there's no
  server-verified session on subsequent requests.
- **`ConfirmOrder.vue` is dead code** — unused stub referencing an undefined `<Placeholder>` component.
- **`Product` TS type omits `status`**, though the backend relies on it heavily.
- **`/waha` inbound webhook** exists but isn't connected downstream.
- **Duplicate-name grouping** in `ProductsTable` means only one variant per product name is ever shown.
- **Catalog is import-batch scoped**: only the newest CSV import's `status=true` rows appear; a new
  upload effectively replaces the visible catalog.

---

## 8. Working on this project

- **Frontend edits**: standard Nuxt 4 / `@nuxt/ui` v4 (Tailwind v4). Keep pt-BR copy and the `#13f2f2`
  brand accent. Match the existing `v-motion` animation and glassmorphism style.
- **Backend edits**: use the **n8n MCP** to inspect the "Nifa Tech" workflow — do not assume a local
  server exists. `n8n_get_workflow` (`structure` → `filtered`), `n8n_validate_workflow` before/after.
  **The live workflow is read-only for you**: build changes in a duplicated staging workflow (e.g.
  `n8n_create_workflow`) and hand it off for the user to test/promote. Never mutate the production
  workflow directly.
- **Library docs**: use the **Context7 MCP** for Nuxt / Nuxt UI / Supabase API questions before relying
  on memory.
- **Testing caution**: confirming a reservation sends a **real WhatsApp message to a real client** — do
  not trigger `create-order` against live data during testing.
- No test suite or linting beyond `@nuxt/eslint` is configured.
