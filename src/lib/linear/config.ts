/**
 * The client id of a Linear OAuth app, set at build time. Optional: with it people can sign in with Linear
 * in one click; without it they connect by pasting an API key of their own. It is not a secret.
 */
export const LINEAR_CLIENT_ID = (import.meta.env.VITE_LINEAR_CLIENT_ID as string | undefined) || undefined;

/** Where Linear sends people back to after they approve the sign-in. Must be listed on the OAuth app. */
export const LINEAR_REDIRECT_URI =
  typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}#/oauth/callback` : "";
