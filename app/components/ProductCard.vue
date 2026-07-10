<script setup lang="ts">
import { currencyFormatter } from "~/utils/formats";
import type { Product } from "~/types/product";

const props = withDefaults(
  defineProps<{
    product: Product;
    ordering?: boolean;
    justOrdered?: boolean;
    layout?: "grid" | "list";
  }>(),
  { layout: "grid" },
);

const emit = defineEmits<{ (e: "order", product: Product): void }>();

const { isReseller } = useAuth();

// Price the current user actually pays — mirrors the server's priceForType.
const price = computed(() => {
  const p = props.product;
  if (isReseller.value) return p.price_nt && p.price_nt > 0 ? p.price_nt : p.price_lojista;
  return p.price_clients && p.price_clients > 0 ? p.price_clients : p.price_lojista;
});

const actionLabel = computed(() => (isReseller.value ? "Reservar" : "Encomendar"));

// Per-category placeholder look when there's no image.
const categoryStyle: Record<string, { icon: string; from: string; to: string; text: string }> = {
  APARELHO: { icon: "i-lucide-smartphone", from: "from-sky-500/20", to: "to-sky-500/5", text: "text-sky-300" },
  PERFUME: { icon: "i-lucide-flower-2", from: "from-amber-500/20", to: "to-amber-500/5", text: "text-amber-300" },
  DECANT: { icon: "i-lucide-flask-round", from: "from-emerald-500/20", to: "to-emerald-500/5", text: "text-emerald-300" },
};
const style = computed(
  () =>
    categoryStyle[props.product.category] ?? {
      icon: "i-lucide-package",
      from: "from-neutral-500/20",
      to: "to-neutral-500/5",
      text: "text-neutral-300",
    },
);

const badgeClass: Record<string, string> = {
  APARELHO: "text-sky-300 bg-sky-400/10 border-sky-400/20",
  PERFUME: "text-amber-300 bg-amber-400/10 border-amber-400/20",
  DECANT: "text-emerald-300 bg-emerald-400/10 border-emerald-400/20",
};
</script>

<template>
  <div
    v-if="layout === 'grid'"
    class="group relative flex flex-col rounded-2xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 overflow-hidden transition-all duration-300 hover:border-[#13f2f2]/25 hover:shadow-[0_0_32px_-12px_rgba(19,242,242,0.4)] hover:-translate-y-0.5"
    :class="justOrdered ? 'opacity-60' : ''"
  >
    <!-- Media -->
    <div class="relative aspect-[4/3] overflow-hidden">
      <img
        v-if="product.image_url"
        :src="product.image_url"
        :alt="product.product_name"
        loading="lazy"
        class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div
        v-else
        class="h-full w-full flex items-center justify-center bg-gradient-to-br"
        :class="[style.from, style.to]"
      >
        <UIcon :name="style.icon" class="w-14 h-14" :class="style.text" />
      </div>

      <!-- Category badge -->
      <span
        class="absolute top-3 left-3 inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border tracking-wide backdrop-blur-sm"
        :class="badgeClass[product.category] ?? 'text-neutral-300 bg-neutral-400/10 border-neutral-400/20'"
      >
        {{ product.category }}
      </span>

      <!-- Stock indicator -->
      <span
        class="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-emerald-500/20 bg-emerald-500/10 text-emerald-300 backdrop-blur-sm"
      >
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Disponível
      </span>
    </div>

    <!-- Body -->
    <div class="flex flex-1 flex-col p-4">
      <h3 class="font-semibold text-sm leading-snug line-clamp-2 min-h-[2.5rem]">
        {{ product.product_name }}
      </h3>

      <div class="mt-3 flex items-end justify-between gap-2">
        <div class="flex flex-col">
          <span class="text-[10px] uppercase tracking-wide text-[var(--ui-text-muted)]">
            {{ isReseller ? "Preço revendedor" : "Preço" }}
          </span>
          <span class="text-lg font-bold text-[#13f2f2] tabular-nums">
            {{ currencyFormatter(price) }}
          </span>
        </div>

        <UButton
          :loading="ordering"
          :disabled="ordering || justOrdered"
          color="secondary"
          size="sm"
          icon="i-lucide-bookmark"
          class="cursor-pointer font-medium rounded-lg transition-all hover:shadow-[0_0_18px_-6px_rgba(19,242,242,0.6)]"
          @click="emit('order', product)"
        >
          {{ justOrdered ? "Feito" : actionLabel }}
        </UButton>
      </div>
    </div>
  </div>

  <!-- LIST ROW -->
  <div
    v-else
    class="group relative flex gap-3 rounded-xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 p-2.5 pr-3 transition-all duration-200 hover:border-[#13f2f2]/25"
    :class="justOrdered ? 'opacity-60' : ''"
  >
    <!-- Thumb -->
    <div class="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg">
      <img
        v-if="product.image_url"
        :src="product.image_url"
        :alt="product.product_name"
        loading="lazy"
        class="h-full w-full object-cover"
      />
      <div
        v-else
        class="h-full w-full flex items-center justify-center bg-gradient-to-br"
        :class="[style.from, style.to]"
      >
        <UIcon :name="style.icon" class="w-6 h-6" :class="style.text" />
      </div>
    </div>

    <!-- Info -->
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-1.5 mb-1">
        <span
          class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border tracking-wide"
          :class="badgeClass[product.category] ?? 'text-neutral-300 bg-neutral-400/10 border-neutral-400/20'"
        >
          {{ product.category }}
        </span>
      </div>
      <!-- Full name, allowed to wrap so it's never cut off -->
      <h3 class="font-semibold text-sm leading-snug">
        {{ product.product_name }}
      </h3>

      <!-- Price + action on their own line, below the name -->
      <div class="mt-2 flex items-center justify-between gap-2">
        <span class="text-base font-bold text-[#13f2f2] tabular-nums">
          {{ currencyFormatter(price) }}
          <span class="text-[10px] font-normal uppercase tracking-wide text-[var(--ui-text-muted)]">
            {{ isReseller ? "revendedor" : "" }}
          </span>
        </span>
        <UButton
          :loading="ordering"
          :disabled="ordering || justOrdered"
          color="secondary"
          size="sm"
          icon="i-lucide-bookmark"
          class="shrink-0 cursor-pointer font-medium rounded-lg transition-all hover:shadow-[0_0_18px_-6px_rgba(19,242,242,0.6)]"
          @click="emit('order', product)"
        >
          {{ justOrdered ? "Feito" : actionLabel }}
        </UButton>
      </div>
    </div>
  </div>
</template>
