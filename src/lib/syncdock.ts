// SyncDock connect hub: Shopify OAuth (authorization code grant) for the SyncDock Odoo module.
// The app credentials stay on this server. The access token is handed to the merchant's Odoo
// server-to-server against a one-time claim code plus the nonce that Odoo created; it is kept
// in memory for at most 15 minutes and never written to disk or put in a URL.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SCOPES =
  "read_orders,read_products,read_inventory,write_inventory,read_locations,read_merchant_managed_fulfillment_orders,write_merchant_managed_fulfillment_orders,read_shipping";
export const CALLBACK_URL = "https://danubeautomation.com/syncdock/callback";
const TTL_MS = 15 * 60 * 1000;

type App = { id: string; secret: string };
type Pending = { shop: string; odoo: string; nonce: string; channel: string; created: number };
export type Tokens = {
  access_token: string;
  scope?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  plan?: string;
};
type Claim = { shop: string; nonce: string; tokens: Tokens; created: number };

const pending = new Map<string, Pending>();
const claims = new Map<string, Claim>();

function sweep() {
  const now = Date.now();
  for (const [k, v] of pending) if (now - v.created > TTL_MS) pending.delete(k);
  for (const [k, v] of claims) if (now - v.created > TTL_MS) claims.delete(k);
}

export function normShop(raw: string | null): string | null {
  const shop = (raw || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop) ? shop : null;
}

export function normOdoo(raw: string | null): string | null {
  try {
    const url = new URL(raw || "");
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

// One app per store (custom distribution) in SYNCDOCK_APPS = {"shop.myshopify.com": {"id": "...", "secret": "..."}},
// or one shared app (public distribution) in SYNCDOCK_CLIENT_ID / SYNCDOCK_CLIENT_SECRET.
export function appFor(shop: string): App | null {
  try {
    const map = JSON.parse(process.env.SYNCDOCK_APPS || "{}") as Record<string, App>;
    if (map[shop]?.id && map[shop]?.secret) return map[shop];
  } catch {
    console.error("SYNCDOCK_APPS is not valid JSON");
  }
  const id = process.env.SYNCDOCK_CLIENT_ID?.trim();
  const secret = process.env.SYNCDOCK_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

const token = () => randomBytes(24).toString("base64url");

export function startConnect(shop: string, odoo: string, nonce: string, channel: string) {
  sweep();
  const state = token();
  pending.set(state, { shop, odoo, nonce, channel, created: Date.now() });
  return state;
}

export function takePending(state: string | null): Pending | null {
  if (!state) return null;
  const item = pending.get(state);
  pending.delete(state);
  return item && Date.now() - item.created <= TTL_MS ? item : null;
}

export function verifyHmac(params: URLSearchParams, secret: string): boolean {
  const given = params.get("hmac") || "";
  const message = [...params.entries()]
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const digest = createHmac("sha256", secret).update(message).digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(given, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function putClaim(shop: string, nonce: string, tokens: Tokens) {
  sweep();
  const code = token();
  claims.set(code, { shop, nonce, tokens, created: Date.now() });
  return code;
}

// POST to Shopify's token endpoint as a form, the way Shopify documents it.
export async function shopifyToken(shop: string, fields: Record<string, string>): Promise<Tokens> {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(fields).toString(),
  });
  const text = await res.text();
  let payload: Tokens & { error?: string; error_description?: string } = { access_token: "" };
  try {
    payload = JSON.parse(text);
  } catch {
    /* Shopify answers some errors with HTML */
  }
  if (!res.ok || !payload.access_token) {
    const reason = payload.error_description || payload.error || text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200);
    throw new Error(`Shopify ${res.status}: ${reason}`);
  }
  return payload;
}

export function takeClaim(code: string, nonce: string): Claim | null {
  sweep();
  const item = claims.get(code);
  if (!item) return null;
  const a = Buffer.from(item.nonce);
  const b = Buffer.from(nonce || "");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  claims.delete(code);
  return item;
}

export function htmlPage(title: string, body: string, status = 200) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} | SyncDock</title>
<style>body{margin:0;color:#374151;font:1.1rem/1.55 system-ui,sans-serif}main{max-width:40rem;margin:auto;padding:3rem 1.2rem}h1{color:#111827;font-size:2rem;letter-spacing:-.02em}a{color:#714B67}</style>
<main><img src="/syncdock-icon.png" alt="" width="56" height="56" style="border-radius:12px"><h1>${esc(title)}</h1>${body}</main></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// ---------------------------------------------------------------------------
// Public (App Store) flow: the merchant installs SyncDock in Shopify, opens it in the admin,
// the page exchanges its App Bridge ID token for an offline token and shows a one-time
// connection code that the merchant types into Odoo.
// ---------------------------------------------------------------------------

// Every app this server knows: the public app plus the per-store custom apps.
export function allApps(): App[] {
  const apps: App[] = [];
  try {
    for (const a of Object.values(JSON.parse(process.env.SYNCDOCK_APPS || "{}") as Record<string, App>)) {
      if (a?.id && a?.secret) apps.push({ id: a.id.trim(), secret: a.secret.trim() });
    }
  } catch {
    /* reported in appFor */
  }
  const id = process.env.SYNCDOCK_CLIENT_ID?.trim();
  const secret = process.env.SYNCDOCK_CLIENT_SECRET?.trim();
  if (id && secret) apps.push({ id, secret });
  return apps;
}

export const appById = (id: string) => allApps().find((a) => a.id === id) || null;

// The app whose secret signed this admin launch URL (?shop&host&timestamp&hmac...).
export function appForLaunch(params: URLSearchParams): App | null {
  return allApps().find((a) => verifyHmac(params, a.secret)) || null;
}

export function isCustomApp(shop: string, app: App): boolean {
  try {
    const map = JSON.parse(process.env.SYNCDOCK_APPS || "{}") as Record<string, App>;
    return map[shop]?.id?.trim() === app.id;
  } catch {
    return false;
  }
}

const b64url = (s: string) => Buffer.from(s, "base64url");

// App Bridge ID token (session token): HS256 JWT signed with the app secret.
export function verifyIdToken(jwt: string): { app: App; shop: string } | null {
  const parts = (jwt || "").split(".");
  if (parts.length !== 3) return null;
  let header: { alg?: string }, claims: { aud?: string; dest?: string; iss?: string; exp?: number; nbf?: number };
  try {
    header = JSON.parse(b64url(parts[0]).toString("utf8"));
    claims = JSON.parse(b64url(parts[1]).toString("utf8"));
  } catch {
    return null;
  }
  if (header.alg !== "HS256" || !claims.aud) return null;
  const app = appById(claims.aud);
  if (!app) return null;
  const sig = createHmac("sha256", app.secret).update(`${parts[0]}.${parts[1]}`).digest();
  const given = b64url(parts[2]);
  if (sig.length !== given.length || !timingSafeEqual(sig, given)) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!claims.exp || claims.exp < now - 5 || (claims.nbf && claims.nbf > now + 5)) return null;
  const shop = normShop(claims.dest || "");
  if (!shop || normShop(claims.iss || "") !== shop) return null;
  return { app, shop };
}

// Connection codes: 12 characters without look-alikes (I, L, O, U, 0, 1), shown as XXXX-XXXX-XXXX.
const CODE_TTL_MS = 60 * 60 * 1000;
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
type CodeItem = { shop: string; tokens: Tokens; plan: string; created: number };
const codes = new Map<string, CodeItem>();

export const normCode = (raw: string) => (raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "");

export function putCode(shop: string, tokens: Tokens, plan: string): string {
  const now = Date.now();
  for (const [k, v] of codes) if (now - v.created > CODE_TTL_MS || v.shop === shop) codes.delete(k);
  const bytes = randomBytes(12);
  const code = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
  codes.set(code, { shop, tokens, plan, created: now });
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
}

export function takeCode(raw: string, shop: string): CodeItem | null {
  const code = normCode(raw);
  const item = codes.get(code);
  if (!item || item.shop !== shop || Date.now() - item.created > CODE_TTL_MS) return null;
  codes.delete(code);
  return item;
}

export async function shopifyTokenExchange(shop: string, app: App, idToken: string): Promise<Tokens> {
  return shopifyToken(shop, {
    client_id: app.id,
    client_secret: app.secret,
    grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
    subject_token: idToken,
    subject_token_type: "urn:ietf:params:oauth:token-type:id_token",
    requested_token_type: "urn:shopify:params:oauth:token-type:offline-access-token",
    expiring: "1",
  });
}

// Plan the store pays for: "free", "basic" or "pro"; stores on their own custom app are "unlimited".
// Read from the Admin API; plan names in Shopify App Pricing must start with Basic or Pro.
export async function currentPlan(shop: string, accessToken: string): Promise<string> {
  const app = appFor(shop);
  if (app && isCustomApp(shop, app)) return "unlimited";
  try {
    const res = await fetch(`https://${shop}/admin/api/2026-10/graphql.json`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shopify-access-token": accessToken },
      body: JSON.stringify({ query: "{ currentAppInstallation { activeSubscriptions { name status } } }" }),
    });
    const data = (await res.json()) as {
      data?: { currentAppInstallation?: { activeSubscriptions?: { name: string; status: string }[] } };
    };
    const subs = data.data?.currentAppInstallation?.activeSubscriptions || [];
    const active = subs.find((s) => s.status === "ACTIVE");
    const name = (active?.name || "").toLowerCase();
    if (name.startsWith("pro")) return "pro";
    if (name.startsWith("basic")) return "basic";
  } catch (error) {
    console.error("SyncDock plan lookup failed for", shop, error instanceof Error ? error.message : error);
  }
  return "free";
}

// Shopify App Pricing plan page; SYNCDOCK_APP_HANDLE is the app handle from the Partner Dashboard.
export function pricingUrl(shop: string): string | null {
  const handle = process.env.SYNCDOCK_APP_HANDLE?.trim();
  if (!handle) return null;
  return `https://admin.shopify.com/store/${shop.replace(/\.myshopify\.com$/, "")}/charges/${handle}/pricing_plans`;
}

// Webhook signature: base64 HMAC-SHA256 of the raw body with the app secret.
export function verifyWebhook(raw: Buffer, hmacHeader: string): App | null {
  const given = Buffer.from(hmacHeader || "", "base64");
  for (const app of allApps()) {
    const digest = createHmac("sha256", app.secret).update(raw).digest();
    if (digest.length === given.length && timingSafeEqual(digest, given)) return app;
  }
  return null;
}
