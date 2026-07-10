import { requireAdmin } from "../../../utils/auth";

/**
 * All orders (admin), newest first, with customer contact + line items.
 * Optional `?date=YYYY-MM-DD` narrows to a single day in America/São_Paulo
 * (UTC−3, no DST in Brazil since 2019). Omit/blank `date` to get every order.
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);

  const { date } = getQuery(event) as { date?: string };

  let query = useSupabase()
    .from("orders")
    .select("*, user:users(id,phone,name), items:order_items(*)")
    .order("created_at", { ascending: false });

  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    // Boundaries of the São Paulo day, expressed in UTC for the timestamptz column.
    const start = new Date(`${date}T00:00:00-03:00`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    query = query
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString());
  }

  const { data, error } = await query;

  if (error) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar encomendas." });
  }
  return data ?? [];
});
