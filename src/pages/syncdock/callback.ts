import type { APIRoute } from "astro";
import { appFor, htmlPage, normShop, putClaim, takePending, verifyHmac } from "../../lib/syncdock";

export const prerender = false;

// Shopify returns here after the merchant approved SyncDock.
export const GET: APIRoute = async ({ url, redirect }) => {
  const params = url.searchParams;
  const shop = normShop(params.get("shop"));
  const code = params.get("code");
  const item = takePending(params.get("state"));
  if (!code || !item) {
    return htmlPage(
      "SyncDock is installed",
      `<p>Now connect the store in Odoo: open <i>Sales → Configuration → Sales channels</i>, add a Shopify channel with your store's myshopify.com address and click <b>Connect with Shopify</b>.</p><p><a href="/syncdock#setup">Setup guide</a></p>`,
    );
  }
  const app = shop ? appFor(shop) : null;
  if (!shop || shop !== item.shop || !app || !verifyHmac(params, app.secret)) {
    return htmlPage("Connection not accepted", "<p>The answer from Shopify could not be verified. Start again from Odoo.</p>", 400);
  }
  let payload: { access_token?: string; scope?: string } = {};
  try {
    const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ client_id: app.id, client_secret: app.secret, code }),
    });
    payload = await res.json();
    if (!res.ok || !payload.access_token) throw new Error(`status ${res.status}`);
  } catch (error) {
    console.error("SyncDock token exchange failed for", shop, error instanceof Error ? error.message : error);
    return htmlPage("Shopify did not issue access", "<p>Try again in a minute. If it keeps failing, write to hello@danubeautomation.com.</p>", 502);
  }
  const claim = putClaim(shop, item.nonce, payload.access_token, payload.scope || "");
  const back = new URL("/ba_channel/shopify/connected", item.odoo);
  back.searchParams.set("claim", claim);
  if (item.channel) back.searchParams.set("channel", item.channel);
  console.log("SyncDock connected", shop);
  return redirect(back.toString(), 302);
};
