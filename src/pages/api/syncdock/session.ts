import type { APIRoute } from "astro";
import { currentPlan, pricingUrl, putCode, shopifyTokenExchange, verifyIdToken } from "../../../lib/syncdock";

export const prerender = false;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });

// Called by the embedded page with "Authorization: Bearer <App Bridge ID token>".
// Exchanges the ID token for an expiring offline token and returns a one-time connection code.
export const POST: APIRoute = async ({ request }) => {
  const idToken = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const session = verifyIdToken(idToken);
  if (!session) return json({ message: "Session expired. Reload the page." }, 401, { "X-Shopify-Retry-Invalid-Session-Request": "1" });
  const { app, shop } = session;
  try {
    const tokens = await shopifyTokenExchange(shop, app, idToken);
    const plan = await currentPlan(shop, tokens.access_token);
    const code = putCode(shop, tokens, plan);
    console.log("SyncDock code issued", shop, plan);
    return json({ shop, code, plan, pricing_url: plan === "unlimited" ? null : pricingUrl(shop) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("SyncDock token exchange failed for", shop, message);
    // A stale ID token comes back as 400: let App Bridge fetch a fresh one and retry.
    if (message.startsWith("Shopify 400")) {
      return json({ message: "Session expired. Reload the page." }, 401, { "X-Shopify-Retry-Invalid-Session-Request": "1" });
    }
    return json({ message: "Shopify did not issue access. Try again in a minute." }, 502);
  }
};
