import { requireAdmin } from "../../../utils/auth";

const STATUSES = ["pending", "preparing", "completed", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

// Inventory is driven purely by the target status:
//  - 'preparing' / 'completed' → products RESERVED (status=false).
//  - 'pending'   / 'cancelled' → products RELEASED  (status=true).
const RESERVES_STOCK = new Set<Status>(["preparing", "completed"]);
const RELEASES_STOCK = new Set<Status>(["pending", "cancelled"]);

/**
 * Admin updates an order's status. Inventory follows the status:
 * moving an order into 'preparing'/'completed' reserves its products;
 * moving it back to 'pending' or to 'cancelled' releases them again.
 * (Reseller orders also reserve their stock at creation — see orders POST.)
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id");
  const body = await readBody<{ status?: Status }>(event);
  const newStatus = body?.status;

  if (!id) throw createError({ statusCode: 400, statusMessage: "ID em falta." });
  if (!newStatus || !STATUSES.includes(newStatus)) {
    throw createError({ statusCode: 400, statusMessage: "Estado inválido." });
  }

  const supabase = useSupabase();

  const { data: order, error } = await supabase
    .from("orders")
    .select("*, items:order_items(product_id)")
    .eq("id", id)
    .maybeSingle();

  if (error || !order) {
    throw createError({ statusCode: 404, statusMessage: "Encomenda não encontrada." });
  }

  const oldStatus = order.status as Status;
  const productIds = ((order.items ?? []) as { product_id: number | null }[])
    .map((i) => i.product_id)
    .filter((pid): pid is number => pid != null);

  // --- inventory side-effects (status-driven, idempotent) ---
  if (newStatus !== oldStatus && productIds.length) {
    if (RESERVES_STOCK.has(newStatus)) {
      await supabase.from("products").update({ status: false }).in("id", productIds);
    } else if (RELEASES_STOCK.has(newStatus)) {
      await supabase.from("products").update({ status: true }).in("id", productIds);
    }
  }

  const { data: updated, error: updErr } = await supabase
    .from("orders")
    .update({ status: newStatus })
    .eq("id", id)
    .select("*")
    .single();

  if (updErr || !updated) {
    throw createError({ statusCode: 500, statusMessage: "Não foi possível atualizar." });
  }

  return { ok: true, order: updated };
});
