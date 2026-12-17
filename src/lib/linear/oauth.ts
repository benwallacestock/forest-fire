/**
 * Linear OAuth via PKCE — browser-only, no client secret needed.
 *
 * Setup steps (one-time per deployment):
 *   1. linear.app/settings/api → "Create new OAuth app"
 *   2. Set the Redirect URL to the same origin where this app is hosted
 *      (e.g. https://your-app.pages.dev/oauth/callback)
 *   3. Tick "Public" so PKCE is allowed (no client secret stored on the client)
 *   4. Drop the client_id into VITE_LINEAR_CLIENT_ID in a .env file or build env
 *
 * Flow:
 *   - Generate a code_verifier (random) + code_challenge (S256 of verifier)
 *   - Stash verifier in sessionStorage, redirect user to Linear
 *   - Linear redirects back with `?code=...&state=...`
 *   - We POST to Linear's token endpoint with the code + the verifier we stashed
 *   - Receive an access_token (and refresh_token); save via storage layer
 */

const AUTH_URL = "https://linear.app/oauth/authorize";
const TOKEN_URL = "https://api.linear.app/oauth/token";

const VERIFIER_KEY = "burnup.oauth.pkce.verifier";
const STATE_KEY = "burnup.oauth.state";

function randomString(length = 64): string {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(input: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
}

function base64UrlEncode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface OAuthConfig {
  clientId: string;
  redirectUri: string;
  /** Linear scopes — typically "read,write" or just "read" for view-only. */
  scope?: string;
}

export async function beginAuth(cfg: OAuthConfig): Promise<void> {
  const verifier = randomString(64);
  const challenge = base64UrlEncode(await sha256(verifier));
  const state = randomString(16);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: cfg.scope ?? "read",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  window.location.assign(`${AUTH_URL}?${params.toString()}`);
}

export interface CompleteAuthInput {
  cfg: OAuthConfig;
  /** The `code` parameter from the redirect URL. */
  code: string;
  /** The `state` parameter from the redirect URL — must match what we sent. */
  state: string;
}

export async function completeAuth({
  cfg,
  code,
  state,
}: CompleteAuthInput): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
}> {
  const expected = sessionStorage.getItem(STATE_KEY);
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!expected || expected !== state) {
    throw new Error("OAuth state mismatch — possible CSRF; bailing.");
  }
  if (!verifier) throw new Error("Missing PKCE verifier (sessionStorage cleared?).");

  const body = new URLSearchParams({
    code,
    redirect_uri: cfg.redirectUri,
    client_id: cfg.clientId,
    grant_type: "authorization_code",
    code_verifier: verifier,
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Token exchange failed: ${res.status} ${txt}`);
  }
  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  sessionStorage.removeItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: json.expires_in ? Date.now() + json.expires_in * 1000 : undefined,
    scope: json.scope,
  };
}

/**
 * Swap a refresh token for a new access token. Linear rotates the refresh
 * token on each use, so the returned one replaces the stored one.
 */
export async function refreshAuth(clientId: string, refreshToken: string): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  scope?: string;
}> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Token refresh failed: ${res.status} ${txt}`);
  }
  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? refreshToken,
    expiresAt: json.expires_in ? Date.now() + json.expires_in * 1000 : undefined,
    scope: json.scope,
  };
}
