import { getUserFromEvent } from "../../utils/auth";

/** Returns the current session user, or { user: null } when not logged in. */
export default defineEventHandler(async (event) => {
  const user = await getUserFromEvent(event);
  return { user };
});
