export interface DbProduct {
  id: number;
  category: string;
  product_name: string;
  price_lojista: number;
  price_nt: number;
  price_clients: number;
  bought_for: number;
  status: boolean;
  image_url: string | null;
  created_at: string;
}

/**
 * Price a customer actually pays, by effective type.
 *
 * ASSUMPTION (easy to change here): resellers pay the promo price `price_nt`
 * when set, otherwise `price_lojista`; regular customers pay `price_clients`
 * when set, otherwise fall back to `price_lojista`. Confirm with the owner.
 */
export function priceForType(
  product: DbProduct,
  type: "regular" | "reseller",
): number {
  if (type === "reseller") {
    return product.price_nt && product.price_nt > 0
      ? product.price_nt
      : product.price_lojista;
  }
  return product.price_clients && product.price_clients > 0
    ? product.price_clients
    : product.price_lojista;
}

/** created_at of the most recent import batch, or null if there are no products. */
export async function currentBatchCreatedAt(
  supabase: ReturnType<typeof useSupabase>,
): Promise<string | null> {
  const { data } = await supabase
    .from("products")
    .select("created_at")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { created_at: string } | null)?.created_at ?? null;
}
