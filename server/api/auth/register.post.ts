import {
  hashPassword,
  issueSession,
  normalizePhone,
  toSafeUser,
  type DbUser,
} from "../../utils/auth";

/**
 * Register a customer with phone + password. Replaces the old WhatsApp-code flow.
 * A user may self-select the "reseller" type, but it stays UNAPPROVED (behaves as
 * a regular customer) until an admin approves it.
 */
export default defineEventHandler(async (event) => {
  const body = await readBody<{
    phone?: string;
    password?: string;
    name?: string;
    accountType?: "regular" | "reseller";
  }>(event);

  const phone = normalizePhone(body?.phone ?? "");
  const password = body?.password ?? "";
  const name = body?.name?.trim() || null;
  const accountType = body?.accountType === "reseller" ? "reseller" : "regular";

  if (phone.length < 10) {
    throw createError({
      statusCode: 400,
      statusMessage: "Número de telefone inválido.",
    });
  }
  if (password.length < 6) {
    throw createError({
      statusCode: 400,
      statusMessage: "A palavra-passe deve ter pelo menos 6 caracteres.",
    });
  }

  const supabase = useSupabase();

  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("phone", phone)
    .maybeSingle();

  if (existing) {
    throw createError({
      statusCode: 409,
      statusMessage: "Já existe uma conta com este número.",
    });
  }

  const password_hash = await hashPassword(password);

  const { data, error } = await supabase
    .from("users")
    .insert({
      phone,
      password_hash,
      name,
      account_type: accountType,
      reseller_approved: false,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw createError({
      statusCode: 500,
      statusMessage: "Não foi possível criar a conta.",
    });
  }

  await issueSession(event, data as DbUser);
  return { user: toSafeUser(data as DbUser) };
});
