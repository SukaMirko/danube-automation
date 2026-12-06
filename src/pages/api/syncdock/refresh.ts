import type { APIRoute } from "astro";
import { appFor, currentPlan, normShop, shopifyToken } from "../../../lib/syncdock";

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Called by the merchant's Odoo: {"shop": "x.myshopify.com", "refresh_token": "..."}.
// The app secret is needed to refresh, so the request goes through here; nothing is stored.
export const POST: APIRoute = async ({ request }) => {
  let body: { shop?: string; refresh_token?: string } = {};
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const shop = normShop(body.shop || "");
  const refresh = String(body.refresh_token || "");
  if (!shop || !refresh) return json({ error: "shop_and_refresh_token_required" }, 400);
  const app = appFor(shop);
  if (!app) return json({ error: "unknown_shop" }, 404);
  try {
    const tokens = await shopifyToken(shop, {
      client_id: app.id,
      client_secret: app.secret,
      grant_type: "refresh_token",
      refresh_token: refresh,
    });
    const plan = await currentPlan(shop, tokens.access_token);
    return json({ ...tokens, plan });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("SyncDock refresh failed for", shop, message);
    return json({ error: "refresh_failed", detail: message.slice(0, 200) }, 400);
  }
};
