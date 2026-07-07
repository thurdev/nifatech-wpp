import { requireAdmin } from "../../../utils/auth";

/**
 * Admin manages a customer: approve/revoke reseller status.
 * Body: { resellerApproved?: boolean, accountType?: 'regular'|'reseller' }.
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "ID em falta." });

  const body = await readBody<{
    resellerApproved?: boolean;
    accountType?: "regular" | "reseller";
  }>(event);

  const patch: Record<string, unknown> = {};
  if (typeof body?.resellerApproved === "boolean") {
    patch.reseller_approved = body.resellerApproved;
  }
  if (body?.accountType === "regular" || body?.accountType === "reseller") {
    patch.account_type = body.accountType;
  }

  if (Object.keys(patch).length === 0) {
    throw createError({ statusCode: 400, statusMessage: "Nada para atualizar." });
  }

  const { data, error } = await useSupabase()
    .from("users")
    .update(patch)
    .eq("id", id)
    .select("id, phone, name, is_admin, account_type, reseller_approved, created_at")
    .single();

  if (error || !data) {
    throw createError({ statusCode: 500, statusMessage: "Não foi possível atualizar." });
  }
  return { ok: true, user: data };
});
