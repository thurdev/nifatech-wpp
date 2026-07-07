export interface Product {
  id: number;
  category: string;
  product_name: string;
  price_lojista: number;
  price_nt: number;
  price_clients: number;
  bought_for: number;
  /** Availability: true = available, false = reserved/unavailable. */
  status?: boolean;
  /** Optional product photo; storefront falls back to a category placeholder. */
  image_url?: string | null;
  created_at: string;
}
