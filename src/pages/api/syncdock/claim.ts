import type { APIRoute } from "astro";
import { normShop, takeClaim, takeCode } from "../../../lib/syncdock";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Called by the merchant's Odoo server, in one of two forms:
//   {"claim", "nonce"}  after "Connect with Shopify" started in Odoo;
//   {"code", "shop"}    with the connection code shown in the Shopify admin.
// Answer: {"shop", "access_token", "scope", "expires_in", "refresh_token", ..., "plan"?}.
export const POST: APIRoute = async ({ request }) => {
  let body: { claim?: string; nonce?: string; code?: string; shop?: string } = {};
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (body.code) {
    const shop = normShop(body.shop || "");
    const item = shop ? takeCode(String(body.code), shop) : null;
    if (!item) return json({ error: "unknown_or_expired" }, 404);
    return json({ shop: item.shop, plan: item.plan, ...item.tokens });
  }
  const item = takeClaim(String(body.claim || ""), String(body.nonce || ""));
  if (!item) return json({ error: "unknown_or_expired" }, 404);
  return json({ shop: item.shop, ...item.tokens });
};
