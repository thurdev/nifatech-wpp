<script setup lang="ts">
import { formatPhone } from "~/utils/formats";

definePageMeta({ layout: false });

const { user, login, register } = useAuth();

// Already signed in → straight to the store.
if (user.value) await navigateTo(user.value.isAdmin ? "/admin" : "/");

const mode = ref<"login" | "register">("login");
const phone = ref("");
const password = ref("");
const name = ref("");
const asReseller = ref(false);
const isLoading = ref(false);
const error = ref("");

const onPhone = (v: string | number) => {
  phone.value = formatPhone(String(v));
  error.value = "";
};

const submit = async () => {
  if (isLoading.value) return;
  const digits = phone.value.replace(/\D/g, "");
  if (digits.length < 10) {
    error.value = "Introduza um número de telefone válido.";
    return;
  }
  if (password.value.length < 6) {
    error.value = "A palavra-passe deve ter pelo menos 6 caracteres.";
    return;
  }

  isLoading.value = true;
  error.value = "";
  try {
    const u =
      mode.value === "login"
        ? await login(digits, password.value)
        : await register({
            phone: digits,
            password: password.value,
            name: name.value.trim() || undefined,
            accountType: asReseller.value ? "reseller" : "regular",
          });
    await navigateTo(u.isAdmin ? "/admin" : "/");
  } catch (e: unknown) {
    error.value =
      (e as { data?: { statusMessage?: string } })?.data?.statusMessage ||
      "Ocorreu um erro. Tente novamente.";
  } finally {
    isLoading.value = false;
  }
};

useSeoMeta({
  title: "Entrar - NifaTech",
  description: "Aceda à sua conta NifaTech.",
  themeColor: "#13f2f2",
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4">
    <AuthBackground />

    <div
      v-motion
      class="relative w-full max-w-md rounded-2xl ring-1 ring-[#13f2f2]/12 bg-black/55 backdrop-blur-2xl shadow-[0_0_60px_-18px_rgba(19,242,242,0.35)] p-8"
      :initial="{ opacity: 0, y: 20 }"
      :enter="{ opacity: 1, y: 0, transition: { duration: 450 } }"
    >
      <!-- Brand -->
      <div class="flex items-center justify-center gap-2.5 mb-7">
        <span class="relative flex-shrink-0">
          <span class="absolute inset-0 rounded-lg bg-[#13f2f2]/20 blur-md" />
          <img
            src="~/assets/images/nifa-logo.png"
            alt="NifaTech"
            class="relative w-9 h-9 rounded-lg object-cover"
          />
        </span>
        <span class="text-logo text-lg tracking-[0.22em] text-white select-none">
          nifa tech
        </span>
      </div>

      <!-- Tabs -->
      <div class="flex gap-1 p-1 mb-6 rounded-xl bg-white/[0.04] border border-white/[0.06]">
        <button
          v-for="m in (['login', 'register'] as const)"
          :key="m"
          class="flex-1 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer"
          :class="
            mode === m
              ? 'bg-[#13f2f2]/12 text-[#13f2f2] shadow-inner'
              : 'text-[var(--ui-text-muted)] hover:text-white'
          "
          @click="mode = m; error = ''"
        >
          {{ m === "login" ? "Entrar" : "Criar conta" }}
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="submit">
        <div v-if="mode === 'register'">
          <label class="block text-xs font-medium text-[var(--ui-text-muted)] uppercase tracking-wider mb-2">
            Nome
          </label>
          <UInput
            v-model="name"
            class="w-full"
            placeholder="O seu nome"
            icon="i-lucide-user"
            size="xl"
            color="secondary"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-[var(--ui-text-muted)] uppercase tracking-wider mb-2">
            Número de telefone
          </label>
          <UInput
            :model-value="phone"
            class="w-full"
            type="tel"
            placeholder="(19) 91234-5678"
            icon="i-heroicons-phone-20-solid"
            maxlength="15"
            size="xl"
            color="secondary"
            @update:model-value="onPhone"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-[var(--ui-text-muted)] uppercase tracking-wider mb-2">
            Palavra-passe
          </label>
          <UInput
            v-model="password"
            class="w-full"
            type="password"
            placeholder="••••••••"
            icon="i-lucide-lock"
            size="xl"
            color="secondary"
          />
        </div>

        <label
          v-if="mode === 'register'"
          class="flex items-start gap-3 p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] cursor-pointer"
        >
          <UCheckbox v-model="asReseller" color="secondary" class="mt-0.5" />
          <span class="text-sm">
            <span class="font-medium">Sou revendedor</span>
            <span class="block text-xs text-[var(--ui-text-muted)] mt-0.5">
              Reservas imediatas após aprovação. Até lá, a conta funciona como cliente normal.
            </span>
          </span>
        </label>

        <p v-if="error" class="text-sm text-red-400">{{ error }}</p>

        <UButton
          type="submit"
          :loading="isLoading"
          :disabled="isLoading"
          class="w-full font-semibold rounded-xl justify-center transition-shadow duration-300 hover:shadow-[0_0_28px_-6px_rgba(19,242,242,0.55)]"
          size="xl"
          color="secondary"
          block
        >
          {{ mode === "login" ? "Entrar" : "Criar conta" }}
        </UButton>
      </form>

      <p class="mt-6 text-center text-xs text-[var(--ui-text-muted)]">
        {{ mode === "login" ? "Ainda não tem conta?" : "Já tem conta?" }}
        <button
          class="text-[#13f2f2] font-medium ml-1 cursor-pointer hover:underline underline-offset-2"
          @click="mode = mode === 'login' ? 'register' : 'login'; error = ''"
        >
          {{ mode === "login" ? "Criar conta" : "Entrar" }}
        </button>
      </p>
    </div>
  </div>
</template>
