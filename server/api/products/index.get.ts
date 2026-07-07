/**
 * Public catalog. Mirrors the original n8n logic: only AVAILABLE (status=true)
 * products from the MOST RECENT import batch (a batch shares one created_at).
 * Now served straight from Supabase (Nitro) so reads no longer hit n8n.
 */
export default defineEventHandler(async () => {
  const supabase = useSupabase();

  // Newest row overall → defines the current batch by its created_at.
  const { data: newest, error: newestErr } = await supabase
    .from("products")
    .select("created_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (newestErr) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar catálogo." });
  }
  if (!newest) return [];

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("status", true)
    .eq("created_at", (newest as { created_at: string }).created_at);

  if (error) {
    throw createError({ statusCode: 500, statusMessage: "Erro ao carregar catálogo." });
  }

  return data ?? [];
});
