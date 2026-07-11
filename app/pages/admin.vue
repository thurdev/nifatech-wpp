<script setup lang="ts">
import { currencyFormatter, formatPhone } from "~/utils/formats";
import { ORDER_STATUS_META, type Order, type OrderStatus } from "~/types/order";

definePageMeta({ middleware: "admin" });

const toast = useToast();
const tab = ref<"orders" | "clients" | "resellers" | "import">("orders");

// --- orders ---
// Today's date (YYYY-MM-DD) in São Paulo, regardless of the server/viewer TZ.
const spToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

// Blank string = every day; defaults to today so o cliente vê o movimento do dia.
const dateFilter = ref<string>(spToday());

const { data: orders, pending: ordersPending, refresh: refreshOrders } =
  await useFetch<Order[]>("/api/admin/orders", {
    query: { date: dateFilter },
    default: () => [],
  });

const statusFilter = ref<OrderStatus | "all">("all");
const visibleOrders = computed(() =>
  statusFilter.value === "all"
    ? orders.value
    : orders.value.filter((o) => o.status === statusFilter.value),
);

const statusItems = (
  Object.keys(ORDER_STATUS_META) as OrderStatus[]
).map((s) => ({ label: ORDER_STATUS_META[s].label, value: s }));

const updatingId = ref<string | null>(null);
const changeStatus = async (order: Order, status: string) => {
  if (status === order.status) return;
  updatingId.value = order.id;
  try {
    await $fetch(`/api/admin/orders/${order.id}`, { method: "PATCH", body: { status } });
    await refreshOrders();
    toast.add({ title: "Estado atualizado", color: "success", icon: "i-lucide-check" });
  } catch {
    toast.add({ title: "Erro ao atualizar", color: "error", icon: "i-lucide-x" });
  } finally {
    updatingId.value = null;
  }
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

// --- resellers ---
interface AdminUser {
  id: string;
  phone: string;
  name: string | null;
  is_admin: boolean;
  account_type: "regular" | "reseller";
  reseller_approved: boolean;
  created_at: string;
}
const { data: users, pending: usersPending, refresh: refreshUsers } =
  await useFetch<AdminUser[]>("/api/admin/users", { default: () => [] });

const resellers = computed(() =>
  users.value.filter((u) => u.account_type === "reseller"),
);
const pendingCount = computed(
  () => resellers.value.filter((u) => !u.reseller_approved).length,
);

const setApproval = async (u: AdminUser, approved: boolean) => {
  try {
    await $fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: { resellerApproved: approved },
    });
    await refreshUsers();
    toast.add({
      title: approved ? "Revendedor aprovado" : "Aprovação removida",
      color: "success",
      icon: "i-lucide-check",
    });
  } catch {
    toast.add({ title: "Erro", color: "error", icon: "i-lucide-x" });
  }
};

// --- clients (all customers, manual type control) ---
const clientSearch = ref("");
const visibleClients = computed(() => {
  const q = clientSearch.value.trim().toLowerCase();
  const list = users.value.filter((u) => !u.is_admin);
  if (!q) return list;
  return list.filter(
    (u) =>
      (u.name ?? "").toLowerCase().includes(q) ||
      formatPhone(u.phone).toLowerCase().includes(q) ||
      u.phone.includes(q),
  );
});

// Setting reseller auto-approves; setting regular revokes approval — in one PATCH.
const updatingTypeId = ref<string | null>(null);
const setType = async (u: AdminUser, type: "regular" | "reseller") => {
  if (u.account_type === type) return;
  updatingTypeId.value = u.id;
  try {
    await $fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: { accountType: type, resellerApproved: type === "reseller" },
    });
    await refreshUsers();
    toast.add({
      title: type === "reseller" ? "Agora é Revendedor" : "Agora é Cliente",
      color: "success",
      icon: "i-lucide-check",
    });
  } catch {
    toast.add({ title: "Erro ao alterar tipo", color: "error", icon: "i-lucide-x" });
  } finally {
    updatingTypeId.value = null;
  }
};

// --- import ---
const selectedFile = ref<File | null>(null);
const importing = ref(false);
const importCsv = async () => {
  if (!selectedFile.value) return;
  importing.value = true;
  const form = new FormData();
  form.append("file", selectedFile.value);
  try {
    await $fetch("/api/admin/products/import", { method: "POST", body: form });
    toast.add({ title: "Produtos importados", color: "success", icon: "i-lucide-check-circle" });
    selectedFile.value = null;
  } catch (e: unknown) {
    toast.add({
      title:
        (e as { data?: { statusMessage?: string } })?.data?.statusMessage ||
        "Erro ao importar",
      color: "error",
      icon: "i-lucide-x-circle",
    });
  } finally {
    importing.value = false;
  }
};

useSeoMeta({ title: "Admin - NifaTech", themeColor: "#13f2f2" });
</script>

<template>
  <div class="min-h-screen">
    <AppHeader />

    <main class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 class="text-2xl font-semibold mb-5">Administração</h1>

      <!-- Tabs -->
      <div class="flex gap-1 p-1 mb-6 rounded-xl bg-white/[0.04] border border-white/[0.06] w-full sm:w-fit overflow-x-auto">
        <button
          v-for="t in ([
            { k: 'orders', label: 'Encomendas', icon: 'i-lucide-receipt-text' },
            { k: 'clients', label: 'Clientes', icon: 'i-lucide-users-round' },
            { k: 'resellers', label: 'Revendedores', icon: 'i-lucide-users' },
            { k: 'import', label: 'Importar', icon: 'i-lucide-upload-cloud' },
          ] as const)"
          :key="t.k"
          class="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer shrink-0 whitespace-nowrap"
          :class="tab === t.k ? 'bg-[#13f2f2]/12 text-[#13f2f2]' : 'text-[var(--ui-text-muted)] hover:text-white'"
          @click="tab = t.k"
        >
          <UIcon :name="t.icon" class="w-4 h-4" />
          {{ t.label }}
          <span
            v-if="t.k === 'resellers' && pendingCount"
            class="ml-1 px-1.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold"
          >
            {{ pendingCount }}
          </span>
        </button>
      </div>

      <!-- ORDERS -->
      <section v-if="tab === 'orders'">
        <div class="flex flex-wrap items-center gap-3 mb-4">
          <!-- Day filter (defaults to today, São Paulo) -->
          <div class="flex items-center gap-1.5">
            <UIcon name="i-lucide-calendar" class="w-4 h-4 text-[var(--ui-text-muted)]" />
            <input
              v-model="dateFilter"
              type="date"
              class="h-8 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-sm text-white outline-none focus:border-[#13f2f2]/50 [color-scheme:dark]"
            />
            <UButton
              size="xs"
              color="secondary"
              variant="soft"
              class="cursor-pointer"
              @click="dateFilter = spToday()"
            >
              Hoje
            </UButton>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              class="cursor-pointer"
              :class="dateFilter ? '' : 'opacity-40 pointer-events-none'"
              @click="dateFilter = ''"
            >
              Todos
            </UButton>
          </div>

          <USelect
            v-model="statusFilter"
            :items="[{ label: 'Todos os estados', value: 'all' }, ...statusItems]"
            value-key="value"
            color="secondary"
            size="sm"
            class="min-w-[12rem]"
          />
          <span class="text-xs text-[var(--ui-text-muted)] tabular-nums">
            {{ visibleOrders.length }} encomenda{{ visibleOrders.length !== 1 ? "s" : "" }}
          </span>
        </div>

        <div v-if="ordersPending" class="space-y-3">
          <div v-for="n in 4" :key="n" class="h-24 rounded-xl bg-white/[0.04] animate-pulse" />
        </div>

        <div
          v-else-if="visibleOrders.length === 0"
          class="py-16 text-center text-sm text-[var(--ui-text-muted)]"
        >
          {{ dateFilter ? "Sem encomendas neste dia." : "Sem encomendas neste estado." }}
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="order in visibleOrders"
            :key="order.id"
            class="rounded-xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 p-4"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <!-- Customer + items -->
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-semibold text-sm">
                    {{ order.user?.name || "Cliente" }}
                  </span>
                  <UBadge
                    :color="order.customer_type === 'reseller' ? 'secondary' : 'neutral'"
                    variant="soft"
                    size="xs"
                  >
                    {{ order.customer_type === "reseller" ? "Revendedor" : "Cliente" }}
                  </UBadge>
                </div>
                <a
                  :href="`https://wa.me/55${order.user?.phone}`"
                  target="_blank"
                  class="inline-flex items-center gap-1 text-xs text-[#13f2f2] hover:underline mt-0.5"
                >
                  <UIcon name="i-lucide-phone" class="w-3 h-3" />
                  {{ formatPhone(String(order.user?.phone ?? "")) }}
                </a>
                <div class="mt-2 text-xs text-[var(--ui-text-muted)] space-y-0.5">
                  <p v-for="item in order.items" :key="item.id">
                    {{ item.quantity }}× {{ item.product_name }}
                    <span class="opacity-60">— {{ currencyFormatter(item.unit_price) }}</span>
                  </p>
                </div>
              </div>

              <!-- Meta + status control -->
              <div class="flex flex-col items-end gap-2">
                <span class="text-[11px] text-[var(--ui-text-muted)]">
                  {{ fmtDate(order.created_at) }}
                </span>
                <span class="text-sm font-bold text-[#13f2f2]">
                  {{ currencyFormatter(order.total) }}
                </span>
                <USelect
                  :model-value="order.status"
                  :items="statusItems"
                  value-key="value"
                  color="secondary"
                  size="sm"
                  :loading="updatingId === order.id"
                  class="min-w-[10rem]"
                  @update:model-value="(s) => changeStatus(order, s)"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- CLIENTS -->
      <section v-else-if="tab === 'clients'">
        <div class="flex flex-wrap items-center gap-3 mb-4">
          <UInput
            v-model="clientSearch"
            icon="i-lucide-search"
            placeholder="Procurar por nome ou telefone…"
            color="secondary"
            size="sm"
            class="w-full sm:w-72"
          />
          <span class="text-xs text-[var(--ui-text-muted)] tabular-nums">
            {{ visibleClients.length }} cliente{{ visibleClients.length !== 1 ? "s" : "" }}
          </span>
        </div>

        <div v-if="usersPending" class="space-y-3">
          <div v-for="n in 4" :key="n" class="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
        </div>
        <div
          v-else-if="visibleClients.length === 0"
          class="py-16 text-center text-sm text-[var(--ui-text-muted)]"
        >
          {{ clientSearch ? "Nenhum cliente encontrado." : "Ainda não há clientes." }}
        </div>
        <div v-else class="space-y-3">
          <div
            v-for="u in visibleClients"
            :key="u.id"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 p-4"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="font-semibold text-sm truncate">{{ u.name || "Sem nome" }}</p>
                <UBadge
                  v-if="u.account_type === 'reseller' && !u.reseller_approved"
                  color="warning"
                  variant="soft"
                  size="xs"
                >
                  Pendente
                </UBadge>
              </div>
              <p class="text-xs text-[var(--ui-text-muted)]">{{ formatPhone(u.phone) }}</p>
            </div>

            <!-- Segmented type toggle -->
            <div
              class="relative flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06] shrink-0"
              :class="updatingTypeId === u.id ? 'opacity-60 pointer-events-none' : ''"
            >
              <button
                class="px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer"
                :class="
                  u.account_type === 'regular'
                    ? 'bg-white/[0.1] text-white shadow-sm'
                    : 'text-[var(--ui-text-muted)] hover:text-white'
                "
                @click="setType(u, 'regular')"
              >
                Cliente
              </button>
              <button
                class="px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer"
                :class="
                  u.account_type === 'reseller'
                    ? 'bg-[#13f2f2]/15 text-[#13f2f2] shadow-sm'
                    : 'text-[var(--ui-text-muted)] hover:text-white'
                "
                @click="setType(u, 'reseller')"
              >
                Revendedor
              </button>
              <UIcon
                v-if="updatingTypeId === u.id"
                name="i-lucide-loader-circle"
                class="w-4 h-4 ml-1 animate-spin text-[var(--ui-text-muted)]"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- RESELLERS -->
      <section v-else-if="tab === 'resellers'">
        <div v-if="usersPending" class="space-y-3">
          <div v-for="n in 3" :key="n" class="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
        </div>
        <div
          v-else-if="resellers.length === 0"
          class="py-16 text-center text-sm text-[var(--ui-text-muted)]"
        >
          Ainda não há contas de revendedor.
        </div>
        <div v-else class="space-y-3">
          <div
            v-for="u in resellers"
            :key="u.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[var(--ui-bg-elevated)]/40 p-4"
          >
            <div>
              <p class="font-semibold text-sm">{{ u.name || "Sem nome" }}</p>
              <p class="text-xs text-[var(--ui-text-muted)]">
                {{ formatPhone(u.phone) }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <UBadge
                :color="u.reseller_approved ? 'success' : 'warning'"
                variant="soft"
                size="sm"
              >
                {{ u.reseller_approved ? "Aprovado" : "Pendente" }}
              </UBadge>
              <UButton
                v-if="!u.reseller_approved"
                color="secondary"
                size="sm"
                icon="i-lucide-check"
                class="cursor-pointer"
                @click="setApproval(u, true)"
              >
                Aprovar
              </UButton>
              <UButton
                v-else
                color="neutral"
                variant="ghost"
                size="sm"
                icon="i-lucide-x"
                class="cursor-pointer"
                @click="setApproval(u, false)"
              >
                Revogar
              </UButton>
            </div>
          </div>
        </div>
      </section>

      <!-- IMPORT -->
      <section v-else class="max-w-xl">
        <p class="text-sm text-[var(--ui-text-muted)] mb-5">
          Carregue um ficheiro CSV (separado por <b>;</b>) para atualizar o catálogo.
          Cada upload substitui a lista visível pela nova.
        </p>
        <div class="space-y-4">
          <UFileUpload
            v-model="selectedFile"
            icon="i-lucide-upload-cloud"
            label="Arraste o ficheiro aqui ou clique para seleccionar"
            description="Apenas ficheiros .CSV"
            accept=".csv"
            layout="list"
            highlight
            color="secondary"
            class="w-full min-h-44 cursor-pointer"
          />
          <UButton
            color="secondary"
            size="lg"
            icon="i-lucide-upload-cloud"
            class="cursor-pointer"
            :loading="importing"
            :disabled="importing || !selectedFile"
            @click="importCsv"
          >
            {{ importing ? "A importar..." : "Importar produtos" }}
          </UButton>
        </div>
      </section>
    </main>
  </div>
</template>
