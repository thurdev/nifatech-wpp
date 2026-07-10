import { requireAdmin } from "../../../utils/auth";

/**
 * All customers (admin). Optional ?pending=1 to list only reseller accounts
 * still awaiting approval.
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const pendingOnly = getQuery(event).pending === "1";

  let query = useSupabase()
    .from("users")
    .select("id, phone, name, is_admin, account_type, reseller_approved, created_at")
    .order("created_at", { ascending: false });

  if (pendingOnly) {
    query = query.eq("account_type", "reseller").eq("reseller_approved", false);
  }

  const { data, error } = await query;
  if (error) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar utilizadores." });
  }
  return data ?? [];
});
