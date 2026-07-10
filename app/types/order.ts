export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "out_for_delivery"
  | "completed"
  | "cancelled";

export interface OrderItem {
  id: string;
  product_id: number | null;
  product_name: string;
  category: string | null;
  unit_price: number;
  quantity: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  customer_type: "regular" | "reseller";
  total: number;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  /** Present on admin listings only. */
  user?: { id: string; phone: string; name: string | null };
}

/** Ordered lifecycle used by both the customer timeline and the admin stepper. */
export const ORDER_FLOW: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "completed",
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; color: string; icon: string }
> = {
  pending: { label: "Pendente", color: "warning", icon: "i-lucide-clock" },
  confirmed: { label: "Confirmado", color: "info", icon: "i-lucide-check" },
  preparing: { label: "Em preparação", color: "info", icon: "i-lucide-package" },
  out_for_delivery: {
    label: "Em entrega",
    color: "secondary",
    icon: "i-lucide-truck",
  },
  completed: { label: "Concluído", color: "success", icon: "i-lucide-check-check" },
  cancelled: { label: "Cancelado", color: "error", icon: "i-lucide-x" },
};
