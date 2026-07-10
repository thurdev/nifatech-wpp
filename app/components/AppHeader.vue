<script setup lang="ts">
import { formatPhone } from "~/utils/formats";

const { user, isAdmin, isReseller, logout } = useAuth();
const route = useRoute();

const links = computed(() => {
  const base = [
    { label: "Loja", to: "/", icon: "i-lucide-store" },
    { label: "Minhas Encomendas", to: "/orders", icon: "i-lucide-receipt-text" },
  ];
  if (isAdmin.value) base.push({ label: "Admin", to: "/admin", icon: "i-lucide-shield" });
  return base;
});

const displayName = computed(
  () => user.value?.name || formatPhone(String(user.value?.phone ?? "")),
);

// Same links as the desktop nav, shaped for UDropdownMenu (mobile).
const mobileItems = computed(() => [
  links.value.map((l) => ({ label: l.label, icon: l.icon, to: l.to })),
]);
</script>

<template>
  <header
    class="sticky top-0 z-50 border-b border-white/[0.07] bg-black/55 backdrop-blur-2xl backdrop-saturate-150 supports-[backdrop-filter]:bg-black/40"
  >
    <div
      class="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#13f2f2]/60 to-transparent"
    />
    <div class="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="flex items-center justify-between h-16 gap-4">
        <!-- Logo + nav -->
        <div class="flex items-center gap-6 min-w-0">
          <NuxtLink to="/" class="flex items-center gap-3 flex-shrink-0">
            <div class="relative flex-shrink-0">
              <div
                class="absolute inset-0 rounded-xl bg-[#13f2f2]/25 blur-md pointer-events-none"
              />
              <img
                src="~/assets/images/nifa-logo.png"
                class="relative w-9 h-9 rounded-xl object-cover"
                alt="NifaTech"
              />
            </div>
            <span
              class="text-logo text-base tracking-[0.2em] text-white/90 select-none hidden xs:inline"
            >
              nifa tech
            </span>
          </NuxtLink>

          <nav class="hidden sm:flex items-center gap-1">
            <NuxtLink
              v-for="link in links"
              :key="link.to"
              :to="link.to"
              class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
              :class="
                route.path === link.to
                  ? 'text-[#13f2f2] bg-[#13f2f2]/10'
                  : 'text-[var(--ui-text-muted)] hover:text-white hover:bg-white/[0.04]'
              "
            >
              <UIcon :name="link.icon" class="w-4 h-4" />
              {{ link.label }}
            </NuxtLink>
          </nav>
        </div>

        <!-- User -->
        <div class="flex items-center gap-2">
          <div class="hidden sm:flex flex-col items-end leading-tight">
            <span class="text-sm font-medium text-white/90 truncate max-w-[10rem]">
              {{ displayName }}
            </span>
            <span
              class="text-[10px] font-semibold uppercase tracking-wide"
              :class="isReseller ? 'text-[#13f2f2]' : 'text-[var(--ui-text-muted)]'"
            >
              {{ isReseller ? "Revendedor" : "Cliente" }}
            </span>
          </div>

          <!-- Mobile nav dropdown (includes Admin when applicable) -->
          <UDropdownMenu
            :items="mobileItems"
            :content="{ align: 'end' }"
            class="sm:hidden"
          >
            <UButton
              class="cursor-pointer"
              color="neutral"
              variant="ghost"
              icon="i-lucide-menu"
            />
          </UDropdownMenu>

          <UTooltip :delay-duration="0" text="Terminar sessão">
            <UButton
              color="error"
              variant="ghost"
              class="cursor-pointer"
              icon="i-lucide-log-out"
              @click="logout"
            />
          </UTooltip>
        </div>
      </div>
    </div>
  </header>
</template>
