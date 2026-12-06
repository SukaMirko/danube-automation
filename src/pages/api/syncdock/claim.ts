import type { APIRoute } from "astro";
import { takeClaim } from "../../../lib/syncdock";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Called by the merchant's Odoo server: {"claim": "...", "nonce": "..."} -> {"shop", "access_token", "scope"}.
export const POST: APIRoute = async ({ request }) => {
  let body: { claim?: string; nonce?: string } = {};
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const item = takeClaim(String(body.claim || ""), String(body.nonce || ""));
  if (!item) return json({ error: "unknown_or_expired" }, 404);
  return json({ shop: item.shop, access_token: item.token, scope: item.scope });
};
