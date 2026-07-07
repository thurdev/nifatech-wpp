import {
  verifyPassword,
  issueSession,
  normalizePhone,
  toSafeUser,
  type DbUser,
} from "../../utils/auth";

/** Log in with phone + password. */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ phone?: string; password?: string }>(event);
  const phone = normalizePhone(body?.phone ?? "");
  const password = body?.password ?? "";

  if (!phone || !password) {
    throw createError({
      statusCode: 400,
      statusMessage: "Introduza o número e a palavra-passe.",
    });
  }

  const { data: user } = await useSupabase()
    .from("users")
    .select("*")
    .eq("phone", phone)
    .maybeSingle();

  // Same error whether the phone is unknown or the password is wrong — don't
  // leak which accounts exist.
  const ok = user && (await verifyPassword(password, (user as DbUser).password_hash));
  if (!ok) {
    throw createError({
      statusCode: 401,
      statusMessage: "Número ou palavra-passe incorretos.",
    });
  }

  await issueSession(event, user as DbUser);
  return { user: toSafeUser(user as DbUser) };
});
