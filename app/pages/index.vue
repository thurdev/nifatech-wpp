<script setup lang="ts">
import { currencyFormatter } from "~/utils/formats";
import type { Product } from "~/types/product";

definePageMeta({ middleware: "auth" });

const { user, isReseller } = useAuth();

const { data: raw, pending, refresh } = await useFetch<Product[]>("/api/products", {
  default: () => [],
});

// Collapse duplicate variants by name (keep the most expensive lojista price),
// matching the original catalog behaviour.
const categoryOrder: Record<string, number> = { APARELHO: 1, PERFUME: 2, DECANT: 3 };
const products = computed(() => {
  const grouped = (raw.value ?? []).reduce((acc, p) => {
    const key = p.product_name.trim().toLowerCase();
    (acc[key] ||= []).push(p);
    return acc;
  }, {} as Record<string, Product[]>);
  return Object.values(grouped)
    .map((list) => list.sort((a, b) => b.price_lojista - a.price_lojista)[0]!)
    .sort(
      (a, b) => (categoryOrder[a.category] ?? 99) - (categoryOrder[b.category] ?? 99),
    );
});

// --- filters ---
const search = ref("");
const category = ref("TODOS");
const sort = ref<"relevance" | "price_asc" | "price_desc" | "name">("relevance");

// Grid/List toggle — defaults to list (mobile + desktop), remembered per visitor.
const view = useCookie<"grid" | "list">("nifa_view", { default: () => "list" });
const containerClass = computed(() =>
  view.value === "list"
    ? "flex flex-col gap-3"
    : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5",
);

const priceOf = (p: Product) =>
  isReseller.value
    ? p.price_nt && p.price_nt > 0
      ? p.price_nt
      : p.price_lojista
    : p.price_clients && p.price_clients > 0
      ? p.price_clients
      : p.price_lojista;

const categories = computed(() => {
  const set = [...new Set(products.value.map((p) => p.category))].sort(
    (a, b) => (categoryOrder[a] ?? 99) - (categoryOrder[b] ?? 99),
  );
  return ["TODOS", ...set];
});
const categoryItems = computed(() =>
  categories.value.map((c) => ({
    label: c === "TODOS" ? "Todas as categorias" : c,
    value: c,
  })),
);

const filtered = computed(() => {
  let list = products.value;
  if (category.value !== "TODOS") list = list.filter((p) => p.category === category.value);
  const q = search.value.trim().toLowerCase();
  if (q) list = list.filter((p) => p.product_name.toLowerCase().includes(q));
  const s = sort.value;
  if (s === "price_asc") list = [...list].sort((a, b) => priceOf(a) - priceOf(b));
  else if (s === "price_desc") list = [...list].sort((a, b) => priceOf(b) - priceOf(a));
  else if (s === "name")
    list = [...list].sort((a, b) => a.product_name.localeCompare(b.product_name));
  return list;
});

// --- ordering flow ---
const selected = ref<Product | null>(null);
const showConfirm = ref(false);
const showSuccess = ref(false);
const ordering = ref(false);
const orderError = ref("");

const openOrder = (product: Product) => {
  if (ordering.value) return;
  selected.value = product;
  orderError.value = "";
  showConfirm.value = true;
};

const confirmOrder = async () => {
  if (ordering.value || !selected.value) return;
  ordering.value = true;
  orderError.value = "";
  try {
    await $fetch("/api/orders", {
      method: "POST",
      body: { productId: selected.value.id },
    });
    showConfirm.value = false;
    showSuccess.value = true;
    await refresh(); // reseller reservations drop out of the catalog
  } catch (e: unknown) {
    orderError.value =
      (e as { data?: { statusMessage?: string } })?.data?.statusMessage ||
      "Não foi possível concluir. Tente novamente.";
  } finally {
    ordering.value = false;
  }
};

const actionVerb = computed(() => (isReseller.value ? "reservar" : "encomendar"));

useSeoMeta({
  title: "Loja - NifaTech",
  description: "Explore o catálogo NifaTech e faça a sua encomenda.",
  themeColor: "#13f2f2",
});
</script>

<template>
  <div class="min-h-screen">
    <div
      class="pointer-events-none fixed inset-x-0 top-0 -z-0 h-72"
      style="background: radial-gradient(60% 100% at 50% 0%, rgba(19,242,242,0.07), transparent 70%)"
    />
    <AppHeader />

    <main class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <!-- Heading -->
      <div class="mb-6">
        <div
          class="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#13f2f2]/20 bg-[#13f2f2]/5 px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#13f2f2]"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-[#13f2f2]" />
          Catálogo ao vivo
        </div>
        <h1 class="text-2xl sm:text-3xl font-semibold tracking-tight">
          Olá{{ user?.name ? `, ${user.name}` : "" }} 👋
        </h1>
        <p class="text-sm text-[var(--ui-text-muted)] mt-1">
          Explore os produtos disponíveis e faça a sua encomenda.
        </p>
      </div>

      <!-- Toolbar -->
      <div class="flex flex-wrap items-center gap-3 mb-6">
        <UInput
          v-model="search"
          class="flex-1 min-w-[12rem] max-w-sm"
          placeholder="Pesquisar produto..."
          icon="i-lucide-search"
          color="secondary"
          size="lg"
        />
        <USelect
          v-model="category"
          :items="categoryItems"
          value-key="value"
          color="secondary"
          size="lg"
          icon="i-lucide-layers"
          class="min-w-[11rem]"
        />
        <USelect
          v-model="sort"
          :items="[
            { label: 'Relevância', value: 'relevance' },
            { label: 'Preço ↑', value: 'price_asc' },
            { label: 'Preço ↓', value: 'price_desc' },
            { label: 'Nome A-Z', value: 'name' },
          ]"
          value-key="value"
          color="secondary"
          size="lg"
          icon="i-lucide-arrow-up-down"
          class="min-w-[9rem]"
        />
        <div class="ml-auto flex items-center gap-3">
          <!-- Grid / List toggle -->
          <div class="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08]">
            <button
              type="button"
              aria-label="Ver em lista"
              class="flex items-center justify-center w-8 h-8 rounded-md transition-all cursor-pointer"
              :class="view === 'list' ? 'bg-[#13f2f2]/12 text-[#13f2f2]' : 'text-[var(--ui-text-muted)] hover:text-white'"
              @click="view = 'list'"
            >
              <UIcon name="i-lucide-list" class="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Ver em grelha"
              class="flex items-center justify-center w-8 h-8 rounded-md transition-all cursor-pointer"
              :class="view === 'grid' ? 'bg-[#13f2f2]/12 text-[#13f2f2]' : 'text-[var(--ui-text-muted)] hover:text-white'"
              @click="view = 'grid'"
            >
              <UIcon name="i-lucide-layout-grid" class="w-4 h-4" />
            </button>
          </div>

          <span
            v-if="!pending"
            class="text-xs text-[var(--ui-text-muted)] tabular-nums"
          >
            {{ filtered.length }} produto{{ filtered.length !== 1 ? "s" : "" }}
          </span>
        </div>
      </div>

      <!-- Loading skeletons -->
      <div v-if="pending" :class="containerClass">
        <!-- List skeleton -->
        <template v-if="view === 'list'">
          <div
            v-for="n in 8"
            :key="n"
            class="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[var(--ui-bg-elevated)]/40 p-2.5 animate-pulse"
          >
            <div class="h-16 w-16 shrink-0 rounded-lg bg-white/[0.04]" />
            <div class="flex-1 space-y-2">
              <div class="h-3 w-16 rounded bg-white/[0.05]" />
              <div class="h-4 w-2/3 rounded bg-white/[0.06]" />
              <div class="h-4 w-20 rounded bg-white/[0.04]" />
            </div>
            <div class="h-8 w-24 rounded-lg bg-white/[0.04]" />
          </div>
        </template>
        <!-- Grid skeleton -->
        <template v-else>
          <div
            v-for="n in 8"
            :key="n"
            class="rounded-2xl border border-white/[0.06] bg-[var(--ui-bg-elevated)]/40 overflow-hidden animate-pulse"
          >
            <div class="aspect-[4/3] bg-white/[0.04]" />
            <div class="p-4 space-y-3">
              <div class="h-4 rounded bg-white/[0.06]" />
              <div class="h-4 w-2/3 rounded bg-white/[0.05]" />
              <div class="h-8 rounded bg-white/[0.04]" />
            </div>
          </div>
        </template>
      </div>

      <!-- Empty -->
      <div
        v-else-if="filtered.length === 0"
        class="flex flex-col items-center justify-center py-20 text-center"
      >
        <div
          class="w-14 h-14 rounded-2xl bg-[var(--ui-bg-elevated)] border border-white/[0.06] flex items-center justify-center mb-4"
        >
          <UIcon name="i-lucide-package-search" class="w-7 h-7 text-[var(--ui-text-muted)]" />
        </div>
        <p class="text-sm font-medium">Nenhum produto encontrado</p>
        <p class="text-xs text-[var(--ui-text-muted)] mt-1 max-w-[16rem]">
          Ajuste a pesquisa ou selecione outra categoria.
        </p>
        <UButton
          v-if="search || category !== 'TODOS'"
          class="mt-4 cursor-pointer"
          color="secondary"
          variant="soft"
          size="sm"
          icon="i-lucide-rotate-ccw"
          @click="search = ''; category = 'TODOS'"
        >
          Limpar filtros
        </UButton>
      </div>

      <!-- Products -->
      <div v-else :class="containerClass">
        <ProductCard
          v-for="p in filtered"
          :key="p.id"
          :product="p"
          :layout="view"
          :ordering="ordering && selected?.id === p.id"
          @order="openOrder"
        />
      </div>
    </main>

    <!-- Confirm modal -->
    <UModal
      v-model:open="showConfirm"
      :ui="{ content: 'ring-1 ring-white/10 bg-black/70 backdrop-blur-2xl' }"
    >
      <template #content>
        <div class="p-7">
          <h2 class="text-lg font-semibold mb-1 capitalize">Confirmar {{ actionVerb }}</h2>
          <p class="text-sm text-[var(--ui-text-muted)] mb-5">
            <template v-if="isReseller">
              O produto será reservado para si de imediato.
            </template>
            <template v-else>
              O seu pedido ficará <b>pendente</b> e será preparado pela loja. Sem reserva imediata.
            </template>
          </p>

          <div
            v-if="selected"
            class="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-bg-elevated)] p-4 mb-5 flex items-center justify-between gap-3"
          >
            <div class="min-w-0">
              <p class="font-semibold text-sm truncate">{{ selected.product_name }}</p>
              <p class="text-xs text-[var(--ui-text-muted)]">{{ selected.category }}</p>
            </div>
            <p class="text-base font-bold text-[#13f2f2] whitespace-nowrap">
              {{ currencyFormatter(priceOf(selected)) }}
            </p>
          </div>

          <p v-if="orderError" class="text-sm text-red-400 mb-4">{{ orderError }}</p>

          <div class="flex gap-3">
            <UButton
              class="flex-1 cursor-pointer"
              color="neutral"
              variant="outline"
              size="lg"
              :disabled="ordering"
              @click="showConfirm = false"
            >
              Cancelar
            </UButton>
            <UButton
              class="flex-1 cursor-pointer capitalize"
              color="secondary"
              size="lg"
              :loading="ordering"
              :disabled="ordering"
              @click="confirmOrder"
            >
              {{ actionVerb }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>

    <!-- Success modal -->
    <UModal
      v-model:open="showSuccess"
      :ui="{ content: 'ring-1 ring-[#13f2f2]/15 bg-black/70 backdrop-blur-2xl' }"
    >
      <template #content>
        <div class="p-8 text-center">
          <div
            class="w-16 h-16 mx-auto mb-5 rounded-2xl bg-[#13f2f2]/10 border border-[#13f2f2]/20 flex items-center justify-center"
          >
            <UIcon name="i-lucide-check" class="w-8 h-8 text-[#13f2f2]" />
          </div>
          <h2 class="text-xl font-semibold mb-1">Pedido registado!</h2>
          <p class="text-sm text-[var(--ui-text-muted)] mb-6">
            Acompanhe o estado em <b>Minhas Encomendas</b>.
          </p>
          <div class="flex gap-3">
            <UButton
              class="flex-1 cursor-pointer"
              color="neutral"
              variant="outline"
              size="lg"
              @click="showSuccess = false"
            >
              Continuar a comprar
            </UButton>
            <UButton
              class="flex-1 cursor-pointer"
              color="secondary"
              size="lg"
              icon="i-lucide-receipt-text"
              to="/orders"
            >
              Ver encomendas
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
