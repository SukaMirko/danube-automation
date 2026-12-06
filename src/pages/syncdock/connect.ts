import type { APIRoute } from "astro";
import { SCOPES, CALLBACK_URL, appFor, htmlPage, normOdoo, normShop, startConnect } from "../../lib/syncdock";

export const prerender = false;

// Started from the SyncDock module in Odoo: /syncdock/connect?shop=...&odoo=...&nonce=...&channel=...
export const GET: APIRoute = ({ url, redirect }) => {
  const shop = normShop(url.searchParams.get("shop"));
  const odoo = normOdoo(url.searchParams.get("odoo"));
  const nonce = (url.searchParams.get("nonce") || "").trim();
  const channel = (url.searchParams.get("channel") || "").replace(/\D/g, "");
  if (!shop) return htmlPage("Check the store domain", "<p>Use your store's myshopify.com address, for example <code>my-store.myshopify.com</code>, not your own domain.</p>", 400);
  if (!odoo) return htmlPage("Odoo address not accepted", "<p>SyncDock connects only to an Odoo that runs on https.</p>", 400);
  if (nonce.length < 20 || nonce.length > 128) return htmlPage("Start again from Odoo", "<p>Open the sales channel in Odoo and click <b>Connect with Shopify</b>.</p>", 400);
  const app = appFor(shop);
  if (!app) {
    return htmlPage(
      "This store is not set up yet",
      `<p>SyncDock has no app for <code>${shop}</code> yet. Write to <a href="mailto:hello@danubeautomation.com">hello@danubeautomation.com</a> and we will send you the install link, usually the same working day.</p>`,
      404,
    );
  }
  const state = startConnect(shop, odoo, nonce, channel);
  const target = new URL(`https://${shop}/admin/oauth/authorize`);
  target.searchParams.set("client_id", app.id);
  target.searchParams.set("scope", SCOPES);
  target.searchParams.set("redirect_uri", CALLBACK_URL);
  target.searchParams.set("state", state);
  return redirect(target.toString(), 302);
};
