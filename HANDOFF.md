# HANDOFF — WAHA → password auth + in-app orders (PR #3)

**Status: code complete, DB migrated, ready to test.**

## What this branch does
Removes the WhatsApp (WAHA) dependency for **login** and **order notifications**,
replacing it with a Nitro backend: password auth (bcrypt) + in-app orders with an
admin fulfilment workflow. The live n8n workflow is untouched — it still only runs
the CSV product parser. See `docs/MIGRATION_SETUP.md` for the full spec/checklist.

## Done
- Backend: `server/api/{auth,orders,admin,products}` + `server/utils/{auth,products,supabase}.ts`.
- Frontend: `login.vue`, `orders.vue`, redesigned `index.vue` + `admin.vue`, `ProductCard.vue`; old WhatsApp modals removed.
- **DB migration RUN on prod (ref `wxzlqzndljrtfhrimjqm`) 2026-07-07** via Supabase MCP:
  `users`/`orders`/`order_items` created (RLS-locked, server-only), `products.image_url` added,
  `orders_set_updated_at` trigger live (search_path hardened). Additive-only — `products` (10.7k rows),
  config, and n8n were NOT touched. Security advisor clean (only expected INFO rls-no-policy).
- `yarn build` passes.

## To run / test locally
1. `.env` is pre-filled (SUPABASE_URL + generated AUTH_SECRET). **Paste the Supabase
   `service_role` key** into `SUPABASE_SERVICE_ROLE_KEY` (Dashboard → Project Settings → API).
2. `yarn install && yarn dev` → http://localhost:3000
3. Register the owner account (phone + password), then in Supabase SQL editor:
   `update public.users set is_admin = true where phone = '<owner digits>';`
   Log out/in → the **Admin** tab appears. Run the checklist in `docs/MIGRATION_SETUP.md`.

## Open decision
- Pricing rule in `server/utils/products.ts` → `priceForType`: resellers pay `price_nt`
  (else `price_lojista`); regular customers pay `price_clients` (else `price_lojista`).
  Confirm with the owner.

## Notes
- Everything (DB, n8n, products) is LIVE. Changes so far are additive/invisible to the
  current client app (new tables are RLS-locked). Don't modify n8n or `products` data.
