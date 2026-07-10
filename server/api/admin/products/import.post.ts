import { requireAdmin } from "../../../utils/auth";

/**
 * Admin CSV product import. The proven parsing/insert pipeline still lives in the
 * (untouched, live) n8n workflow — we just bridge to it with the new session auth:
 *   1. mint an n8n admin token server-side (the owner's phone must be in n8n's
 *      config.admin_number, which it already is),
 *   2. forward the uploaded CSV to n8n's JWT-protected /nifatech/products webhook.
 *
 * This keeps n8n as the importer (no risky re-implementation of the CSV parser)
 * while removing the browser's dependency on the old WhatsApp/admin token flow.
 */
export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event);
  const base = useRuntimeConfig().n8nBaseUrl as string;

  const parts = await readMultipartFormData(event);
  const filePart = parts?.find((p) => p.name === "file" && p.filename);
  if (!filePart) {
    throw createError({ statusCode: 400, statusMessage: "Ficheiro CSV em falta." });
  }

  // 1. Obtain an n8n admin token (this webhook is allowlist-only, sends no WhatsApp).
  let token: string;
  try {
    const res = await $fetch<{ token: string }>(`${base}/nifatech/verify-phone/admin`, {
      method: "POST",
      body: { phoneNumber: admin.phone },
    });
    token = res.token;
  } catch {
    throw createError({
      statusCode: 403,
      statusMessage:
        "Este número não está autorizado para importação no n8n (config.admin_number).",
    });
  }

  // 2. Forward the CSV to the existing n8n import webhook.
  const form = new FormData();
  form.append(
    "file",
    new Blob([filePart.data], { type: filePart.type || "text/csv" }),
    filePart.filename,
  );

  try {
    const result = await $fetch(`${base}/nifatech/products`, {
      method: "POST",
      body: form,
      headers: { Authorization: `Bearer ${token}` },
    });
    return { ok: true, result };
  } catch {
    throw createError({ statusCode: 502, statusMessage: "Falha ao importar no n8n." });
  }
});
