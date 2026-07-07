# Migration setup & testing — password auth + in-app orders

This branch replaces the WhatsApp (WAHA) dependency for **login** and **order
notifications** with a Nitro backend (password auth + in-app orders). The live
n8n workflow is **not** modified — it keeps only the CSV product parser.

Do these steps in a **staging/preview** environment first and test everything
before promoting to production.

---

## 1. Run the database migration

Supabase Dashboard → **SQL Editor** → paste and run
[`supabase/migrations/0001_auth_orders.sql`](../supabase/migrations/0001_auth_orders.sql).

It creates `users`, `orders`, `order_items`, adds `products.image_url`, and locks
the new tables with RLS (only the server's service-role key can touch them). Safe
to re-run.

## 2. Set environment variables

Local: copy `.env.example` → `.env` and fill it. On Vercel: Project → Settings →
Environment Variables (add the same keys).

| Var | Where to get it |
|-----|-----------------|
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | same page — the **service_role** key (secret!) |
| `AUTH_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `N8N_BASE_URL` | leave default `https://n8n.thur.dev/webhook` |

## 3. Run

```bash
yarn install
yarn dev      # http://localhost:3000
```

## 4. Create the admin (owner) account

1. Open the app → **Criar conta** → register with the owner's phone + a password.
2. Promote it to admin in Supabase SQL editor:
   ```sql
   update public.users set is_admin = true where phone = '<owner digits>';
   ```
3. Log out / back in → the **Admin** tab appears in the header.

> The CSV import bridges to n8n using the owner's phone, so that phone must exist
> in n8n's `config.admin_number` (it already does today).

---

## 5. Test checklist

**Auth**
- [ ] Register a regular customer → lands on the store.
- [ ] Log out, log back in with the same phone + password.
- [ ] Wrong password → clear error, no login.
- [ ] Duplicate phone on register → "Já existe uma conta".

**Regular customer (deferred / soft)**
- [ ] Place an order → success modal, **no reservation** (product stays in the catalog).
- [ ] Order appears in **Minhas Encomendas** as *Pendente*.

**Reseller (immediate reservation)**
- [ ] Register a second account as **reseller** → shows as a normal client until approved.
- [ ] Admin → **Revendedores** → **Aprovar**.
- [ ] Log in as that reseller → prices show "Preço revendedor"; placing an order
      **reserves** the product (it disappears from the catalog immediately).
- [ ] A second reseller ordering the same unit gets "já não está disponível" (no double-reserve).

**Admin order management**
- [ ] Admin → **Encomendas**: customer name + phone (WhatsApp link) always visible.
- [ ] Change a regular order Pendente → Confirmado → its product gets reserved (stock deduction on confirm).
- [ ] Cancel an order → its product returns to the catalog.

**CSV import**
- [ ] Admin → **Importar** → upload a CSV → "Produtos importados"; new batch shows in the store.

**Storefront**
- [ ] Search, category filter, sort, empty state, loading skeletons.
- [ ] Products with no image show a category placeholder.

---

## 6. ⚠️ Confirm before promoting

- **Pricing rule** (`server/utils/products.ts` → `priceForType`): resellers pay
  `price_nt` (else `price_lojista`); regular customers pay `price_clients` (else
  `price_lojista`). Tell me if this is wrong and I'll adjust.
- **Existing users**: the old WhatsApp login is gone — everyone registers fresh
  with a password. There is no automatic migration of old "sessions".
- **Cutover**: once validated, this app stops calling n8n for auth/orders. You can
  later retire those n8n branches (verify-phone/code, create-order, WhatsApp sends)
  since nothing calls them anymore — but that's a separate, optional cleanup.

## 7. Optional follow-ups (not in this PR)

- Product image upload UI in admin (schema is ready via `products.image_url`).
- Multi-item cart (the orders API already accepts multiple line items).
- Rate-limiting on login/register.
