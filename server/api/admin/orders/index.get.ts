import { requireAdmin } from "../../../utils/auth";

/** All orders (admin), newest first, with customer contact + line items. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);

  const { data, error } = await useSupabase()
    .from("orders")
    .select("*, user:users(id,phone,name), items:order_items(*)")
    .order("created_at", { ascending: false });

  if (error) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar encomendas." });
  }
  return data ?? [];
});
