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
