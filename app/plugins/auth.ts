/** Hydrate the auth user once on app start (server-side, cookie forwarded). */
export default defineNuxtPlugin(async () => {
  const { loaded, fetchMe } = useAuth();
  if (!loaded.value) await fetchMe();
});
