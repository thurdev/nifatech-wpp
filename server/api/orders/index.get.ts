import { requireUser } from "../../utils/auth";

/** The current customer's own orders, newest first, with line items. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event);

  const { data, error } = await useSupabase()
    .from("orders")
    .select("*, items:order_items(*)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar encomendas." });
  }
  return data ?? [];
});
