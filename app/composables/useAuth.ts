import type { AuthUser } from "~/types/auth";

interface RegisterPayload {
  phone: string;
  password: string;
  name?: string;
  accountType?: "regular" | "reseller";
}

/**
 * Client auth state. Replaces the old cookie-based `useVerification` — the real
 * session now lives in an httpOnly cookie the browser can't read, so we mirror
 * the user here via /api/auth/me.
 */
export function useAuth() {
  const user = useState<AuthUser | null>("auth-user", () => null);
  const loaded = useState<boolean>("auth-loaded", () => false);

  async function fetchMe() {
    // useRequestFetch forwards the session cookie during SSR.
    const f = useRequestFetch();
    try {
      const { user: u } = await f<{ user: AuthUser | null }>("/api/auth/me");
      user.value = u;
    } catch {
      user.value = null;
    }
    loaded.value = true;
    return user.value;
  }

  async function login(phone: string, password: string) {
    const { user: u } = await $fetch<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: { phone, password },
    });
    user.value = u;
    loaded.value = true;
    return u;
  }

  async function register(payload: RegisterPayload) {
    const { user: u } = await $fetch<{ user: AuthUser }>("/api/auth/register", {
      method: "POST",
      body: payload,
    });
    user.value = u;
    loaded.value = true;
    return u;
  }

  async function logout() {
    try {
      await $fetch("/api/auth/logout", { method: "POST" });
    } finally {
      user.value = null;
      await navigateTo("/login");
    }
  }

  const isAdmin = computed(() => !!user.value?.isAdmin);
  const isReseller = computed(() => user.value?.effectiveType === "reseller");

  return { user, loaded, isAdmin, isReseller, fetchMe, login, register, logout };
}
