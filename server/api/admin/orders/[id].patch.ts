import { requireAdmin } from "../../../utils/auth";

const STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "completed",
  "cancelled",
] as const;
type Status = (typeof STATUSES)[number];

/**
 * Admin updates an order's status, keeping inventory consistent:
 *  - regular order 'pending' → 'confirmed': reserve its products now
 *    (deferred stock deduction — the owner confirms they sourced them).
 *  - any order → 'cancelled': release its products back to available.
 *  (reseller orders reserved their stock at creation, so no action on confirm.)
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

  // --- inventory side-effects ---
  if (newStatus === "cancelled" && oldStatus !== "cancelled" && productIds.length) {
    // Release whatever this order was holding.
    await supabase.from("products").update({ status: true }).in("id", productIds);
  } else if (
    order.customer_type === "regular" &&
    oldStatus === "pending" &&
    newStatus === "confirmed" &&
    productIds.length
  ) {
    // Deferred reservation: now that the owner confirmed, take the stock.
    await supabase.from("products").update({ status: false }).in("id", productIds);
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
