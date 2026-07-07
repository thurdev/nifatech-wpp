<script setup lang="ts">
import { currencyFormatter } from "~/utils/formats";
import { ORDER_STATUS_META, ORDER_FLOW, type Order } from "~/types/order";

definePageMeta({ middleware: "auth" });

const { data: orders, pending } = await useFetch<Order[]>("/api/orders", {
  default: () => [],
});

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const stepIndex = (status: Order["status"]) => ORDER_FLOW.indexOf(status);

useSeoMeta({ title: "Minhas Encomendas - NifaTech", themeColor: "#13f2f2" });
</script>

<template>
  <div class="min-h-screen">
    <AppHeader />

    <main class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight mb-1">
        Minhas Encomendas
      </h1>
      <p class="text-sm text-[var(--ui-text-muted)] mb-7">
        Acompanhe o estado de cada pedido.
      </p>

      <!-- Loading -->
      <div v-if="pending" class="space-y-4">
        <div
          v-for="n in 3"
          :key="n"
          class="h-40 rounded-2xl border border-white/[0.06] bg-[var(--ui-bg-elevated)]/40 animate-pulse"
        />
      </div>

      <!-- Empty -->
      <div
        v-else-if="orders.length === 0"
        class="flex flex-col items-center justify-center py-20 text-center"
      >
        <div
          class="w-14 h-14 rounded-2xl bg-[var(--ui-bg-elevated)] border border-white/[0.06] flex items-center justify-center mb-4"
        >
          <UIcon name="i-lucide-receipt-text" class="w-7 h-7 text-[var(--ui-text-muted)]" />
        </div>
        <p class="text-sm font-medium">Ainda não tem encomendas</p>
        <p class="text-xs text-[var(--ui-text-muted)] mt-1">Explore a loja e faça o seu primeiro pedido.</p>
        <UButton class="mt-4 cursor-pointer" color="secondary" to="/" icon="i-lucide-store">
          Ir para a loja
        </UButton>
      </div>

      <!-- Orders -->
      <div v-else class="space-y-4">
        <div
          v-for="order in orders"
          :key="order.id"
          class="rounded-2xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 p-5"
        >
          <div class="flex items-start justify-between gap-3 mb-4">
            <div>
              <p class="text-xs text-[var(--ui-text-muted)] font-mono">
                #{{ order.id.slice(0, 8) }}
              </p>
              <p class="text-xs text-[var(--ui-text-muted)] mt-0.5">
                {{ fmtDate(order.created_at) }}
              </p>
            </div>
            <UBadge
              :color="ORDER_STATUS_META[order.status].color as any"
              variant="soft"
              :icon="ORDER_STATUS_META[order.status].icon"
            >
              {{ ORDER_STATUS_META[order.status].label }}
            </UBadge>
          </div>

          <!-- Items -->
          <div class="divide-y divide-white/[0.05] mb-4">
            <div
              v-for="item in order.items"
              :key="item.id"
              class="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span class="min-w-0 truncate">
                <span class="text-[var(--ui-text-muted)]">{{ item.quantity }}×</span>
                {{ item.product_name }}
              </span>
              <span class="whitespace-nowrap tabular-nums">
                {{ currencyFormatter(item.unit_price * item.quantity) }}
              </span>
            </div>
          </div>

          <!-- Progress (hidden when cancelled) -->
          <div
            v-if="order.status !== 'cancelled'"
            class="flex items-center gap-1 mb-4"
          >
            <template v-for="(step, i) in ORDER_FLOW" :key="step">
              <div
                class="h-1.5 flex-1 rounded-full transition-colors"
                :class="i <= stepIndex(order.status) ? 'bg-[#13f2f2]' : 'bg-white/[0.08]'"
              />
            </template>
          </div>

          <div class="flex items-center justify-between">
            <span
              v-if="order.status === 'cancelled'"
              class="text-xs text-red-400 font-medium"
            >
              Encomenda cancelada
            </span>
            <span v-else class="text-xs text-[var(--ui-text-muted)]">
              {{ ORDER_STATUS_META[order.status].label }}
            </span>
            <span class="text-sm font-bold text-[#13f2f2] tabular-nums">
              Total: {{ currencyFormatter(order.total) }}
            </span>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
