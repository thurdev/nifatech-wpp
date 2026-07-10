import { requireAdmin } from "../../../utils/auth";

/**
 * Admin CSV product import — fully in-app, no n8n.
 *
 * Faithfully replicates the original n8n pipeline (Extract → Format → Prepare →
 * Insert) so the client's existing CSV format keeps working:
 *   - `;`-delimited CSV,
 *   - header normalisation (strip accents, spaces→_, lowercase, preço→preco…),
 *   - PT-BR number parsing ("1.234,56" → 1234.56),
 *   - one shared `created_at` per upload (= one catalogue "batch"; the storefront
 *     shows the most recent batch), dropping rows with no `categoria`.
 *
 * Protected by our own session auth (requireAdmin) — no JWT/admin_number dance.
 */

/** Minimal RFC-4180-ish CSV parser with a configurable delimiter. */
function parseCsv(text: string, delimiter = ";"): Record<string, string>[] {
  const input = text.replace(/^﻿/, ""); // strip BOM
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (inQuotes) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0) return [];

  const headers = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((r) => r.some((v) => v.trim() !== "")) // skip blank lines
    .map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? "";
      });
      return obj;
    });
}

/** Header normalisation — mirrors the n8n "Format Data" node exactly. */
function normalizeKey(key: string): string {
  let k = String(key);
  k = k.replace(/\?/g, "c");
  k = k.normalize("NFD").replace(/[̀-ͯ]/g, "");
  k = k.replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();
  k = k
    .replace(/^preo_/, "preco_")
    .replace(/_preo_/, "_preco_")
    .replace(/preo$/, "preco")
    .replace(/^pea_/, "peca_")
    .replace(/_pea_/, "_peca_")
    .replace(/pea$/, "peca");
  return k;
}

/** PT-BR number: "1.234,56" → 1234.56. Empty/invalid → null. */
function parsePtNumber(v: string | undefined): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export default defineEventHandler(async (event) => {
  await requireAdmin(event);

  const parts = await readMultipartFormData(event);
  const filePart = parts?.find((p) => p.name === "file" && p.filename);
  if (!filePart) {
    throw createError({ statusCode: 400, statusMessage: "Ficheiro CSV em falta." });
  }

  const text = new TextDecoder("utf-8").decode(filePart.data);
  const parsed = parseCsv(text, ";");
  if (parsed.length === 0) {
    throw createError({ statusCode: 400, statusMessage: "CSV vazio ou ilegível." });
  }

  const createdAt = new Date().toISOString(); // one batch, UTC (timestamptz)

  const rows = parsed
    .map((item) => {
      const j: Record<string, string> = {};
      for (const [k, val] of Object.entries(item)) j[normalizeKey(k)] = val;
      return {
        category: j.categoria != null ? j.categoria.toUpperCase() : "Other",
        product_name: j.produto ?? "NO-NAME",
        bought_for: parsePtNumber(j.preco_unitario_compra) ?? 0,
        price_lojista: parsePtNumber(j.preco_lojista) ?? 0,
        price_clients: parsePtNumber(j.preco_clientes) ?? 0,
        price_nt: parsePtNumber(j.parceiro_nt) ?? 0,
        created_at: createdAt,
      };
    })
    .filter((r) => r.category !== "Other");

  if (rows.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage:
        "Nenhuma linha válida encontrada. Verifique se o CSV usa ';' e tem a coluna 'categoria'.",
    });
  }

  // Insert in chunks so large files don't hit a single-request payload limit.
  const supabase = useSupabase();
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await supabase.from("products").insert(rows.slice(i, i + CHUNK));
    if (error) {
      throw createError({
        statusCode: 500,
        statusMessage: `Falha ao inserir produtos (linha ~${i}): ${error.message}`,
      });
    }
  }

  return { ok: true, inserted: rows.length, batch: createdAt };
});
