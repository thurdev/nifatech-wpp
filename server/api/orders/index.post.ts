import { requireUser } from "../../utils/auth";
import { priceForType, currentBatchCreatedAt, type DbProduct } from "../../utils/products";

interface IncomingItem {
  productId: number;
  quantity?: number;
}

/**
 * Create an order. NO WhatsApp is sent — this is the whole point of the migration.
 *
 * Inventory behaviour depends on the buyer's EFFECTIVE type:
 *  - reseller (approved): products are RESERVED immediately (status=false), atomically,
 *    so two resellers can't grab the same unit. Same-day delivery model.
 *  - regular: NOTHING is reserved. The order is 'pending' and the owner sources the
 *    product later; stock is only affected when the admin advances the order.
 *
 * Accepts either { items: [{ productId, quantity }] } or legacy { productId }.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const supabase = useSupabase();

  const body = await readBody<{ items?: IncomingItem[]; productId?: number }>(event);

  // Normalise to a list of { productId, quantity }.
  const rawItems: IncomingItem[] =
    body?.items && Array.isArray(body.items)
      ? body.items
      : body?.productId != null
        ? [{ productId: body.productId, quantity: 1 }]
        : [];

  const items = rawItems
    .map((i) => ({ productId: Number(i.productId), quantity: Math.max(1, Number(i.quantity) || 1) }))
    .filter((i) => Number.isFinite(i.productId));

  if (items.length === 0) {
    throw createError({ statusCode: 400, statusMessage: "Nenhum produto no pedido." });
  }

  // Everything must belong to the current catalog batch.
  const batchCreatedAt = await currentBatchCreatedAt(supabase);
  if (!batchCreatedAt) {
    throw createError({ statusCode: 409, statusMessage: "Catálogo indisponível." });
  }

  const ids = [...new Set(items.map((i) => i.productId))];
  const { data: products, error: prodErr } = await supabase
    .from("products")
    .select("*")
    .in("id", ids)
    .eq("created_at", batchCreatedAt);

  if (prodErr) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao validar produtos." });
  }

  const byId = new Map<number, DbProduct>((products ?? []).map((p) => [p.id, p as DbProduct]));
  for (const it of items) {
    if (!byId.has(it.productId)) {
      throw createError({
        statusCode: 404,
        statusMessage: "Produto não encontrado ou fora do catálogo atual.",
      });
    }
  }

  const type = user.effectiveType;

  // --- resellers: reserve atomically, reverting on any conflict ---------------
  const reserved: number[] = [];
  if (type === "reseller") {
    for (const id of ids) {
      const { data: updated, error } = await supabase
        .from("products")
        .update({ status: false })
        .eq("id", id)
        .eq("status", true) // conditional => atomic guard against double-reserve
        .select("id");

      if (error || !updated || updated.length === 0) {
        // Roll back anything already reserved in this request.
        if (reserved.length) {
          await supabase.from("products").update({ status: true }).in("id", reserved);
        }
        throw createError({
          statusCode: 409,
          statusMessage: `O produto "${byId.get(id)?.product_name ?? id}" já não está disponível.`,
        });
      }
      reserved.push(id);
    }
  }

  // --- build order + items ----------------------------------------------------
  const orderItems = items.map((it) => {
    const p = byId.get(it.productId)!;
    return {
      product_id: p.id,
      product_name: p.product_name,
      category: p.category,
      unit_price: priceForType(p, type),
      quantity: it.quantity,
    };
  });
  const total = orderItems.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);

  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .insert({ user_id: user.id, status: "pending", customer_type: type, total })
    .select("*")
    .single();

  if (orderErr || !order) {
    if (reserved.length) {
      await supabase.from("products").update({ status: true }).in("id", reserved);
    }
    throw createError({ statusCode: 500, statusMessage: "Não foi possível criar o pedido." });
  }

  const { error: itemsErr } = await supabase
    .from("order_items")
    .insert(orderItems.map((i) => ({ ...i, order_id: order.id })));

  if (itemsErr) {
    // Best-effort cleanup so we never leave a headless order behind.
    await supabase.from("orders").delete().eq("id", order.id);
    if (reserved.length) {
      await supabase.from("products").update({ status: true }).in("id", reserved);
    }
    throw createError({ statusCode: 500, statusMessage: "Não foi possível criar o pedido." });
  }

  return { ok: true, order: { ...order, items: orderItems } };
});
