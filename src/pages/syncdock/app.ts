import type { APIRoute } from "astro";
import { appForLaunch, htmlPage, normOdoo, normShop } from "../../lib/syncdock";

export const prerender = false;

// App URL of the SyncDock Shopify app: the page the merchant sees inside the Shopify admin.
// It loads App Bridge, gets an ID token and asks /api/syncdock/session for a connection code.
export const GET: APIRoute = async ({ url }) => {
  const params = url.searchParams;
  const shop = normShop(params.get("shop"));
  const app = shop && params.get("hmac") ? appForLaunch(params) : null;
  if (!shop || !app) {
    return htmlPage(
      "Open SyncDock from your Shopify admin",
      `<p>This page works inside Shopify. Install SyncDock from the Shopify App Store, then open it under <i>Apps</i> in your Shopify admin.</p><p><a href="/syncdock">About SyncDock</a></p>`,
      400,
    );
  }
  // Shown only while SYNCDOCK_DEMO_URL is set (App Store review); remove the variable afterwards.
  const demo = normOdoo(process.env.SYNCDOCK_DEMO_URL || null);
  const demoCard = demo
    ? `<section class="card">
    <h2>Reviewing SyncDock? Use our demo Odoo</h2>
    <p style="margin:0">The module is already installed there, so there is nothing to download. Log in with the test account from the testing instructions, then follow steps 2 to 4 below.</p>
    <div class="row"><a class="btn" href="${demo}" target="_blank" rel="noopener">Open demo Odoo</a></div>
  </section>`
    : "";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="shopify-api-key" content="${app.id}">
<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
<title>SyncDock</title>
<style>
  :root{--ink:#111827;--muted:#4b5563;--line:#e5e7eb;--brand:#714B67}
  body{margin:0;background:#f6f6f7;color:var(--muted);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  main{max-width:46rem;margin:0 auto;padding:1.5rem 1rem 3rem}
  .card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:1.4rem 1.5rem;margin-bottom:1rem}
  h1{margin:0;color:var(--ink);font-size:1.35rem}
  h2{margin:0 0 .6rem;color:var(--ink);font-size:1.05rem}
  .head{display:flex;gap:.9rem;align-items:center;margin-bottom:1rem}
  .code{font:600 1.9rem/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;color:var(--ink);background:#f3f4f6;border-radius:8px;padding:.7rem 1rem;display:inline-block}
  button,a.btn{font:inherit;font-weight:600;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:8px;padding:.5rem .9rem;cursor:pointer;text-decoration:none;display:inline-block}
  button.primary{background:var(--brand);border-color:var(--brand);color:#fff}
  ol{padding-left:1.2rem;margin:.4rem 0 0}li{margin:.3rem 0}
  .muted{font-size:.88rem}.err{color:#b42318}
  .row{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;margin-top:.8rem}
  .note{margin:0 0 1rem;background:#eef4ff;color:#1e3a5f;border-radius:12px;padding:.8rem 1.1rem}
  .plan{display:inline-block;background:#ecfdf3;color:#067647;border-radius:999px;padding:.1rem .6rem;font-weight:600;font-size:.85rem}
</style>
</head>
<body>
<main>
  <div class="head"><img src="/syncdock-icon.png" alt="" width="44" height="44" style="border-radius:10px"><div><h1>SyncDock</h1><div class="muted">Shopify orders in Odoo</div></div></div>
  <p class="note"><b>Everything runs in your browser.</b> SyncDock works here in Shopify, and Odoo is a web application. No desktop app is needed.</p>
  ${demoCard}
  <section class="card">
    <h2>Connect your Odoo</h2>
    <div id="status">Preparing your connection code…</div>
    <div id="codebox" hidden>
      <p style="margin-top:0">Your one-time connection code for <b>${shop}</b>:</p>
      <div class="code" id="code"></div>
      <div class="row"><button class="primary" id="copy">Copy code</button><button id="again">New code</button><span class="muted">Valid for 60 minutes, works once.</span></div>
    </div>
  </section>
  <section class="card">
    <h2>In Odoo, in your browser</h2>
    <ol>
      <li>Log in to your Odoo. The free SyncDock add-on must be active there; your Odoo administrator adds it to the Odoo server once. <a href="https://danubeautomation.com/syncdock#odoo-module" target="_blank" rel="noopener">How to add it</a></li>
      <li>Open <i>Settings → Channels → Sales channels</i> and create a channel of type <b>Shopify</b>.</li>
      <li>Enter <b>${shop}</b> as the store address, choose <b>SyncDock app (connection code)</b>, paste the code and click <b>Connect with code</b>.</li>
      <li>Click <b>Test connection</b>, then <b>Import orders</b>. Test mode is on until you switch it off.</li>
    </ol>
    <p class="muted">Step-by-step guide: <a href="https://danubeautomation.com/syncdock#setup" target="_blank" rel="noopener">danubeautomation.com/syncdock</a></p>
  </section>
  <section class="card">
    <h2>Plan</h2>
    <div id="plan">…</div>
  </section>
  <p class="muted">Help: <a href="mailto:hello@danubeautomation.com">hello@danubeautomation.com</a> · <a href="/syncdock/privacy" target="_blank">Privacy</a> · <a href="/syncdock/terms" target="_blank">Terms</a> · <a href="/syncdock/security" target="_blank">Security</a></p>
</main>
<script>
const PLANS = {free: "Free, up to 50 orders a month", basic: "Basic, unlimited order import", pro: "Pro, orders, stock and shipments", unlimited: "Unlimited (own app)"};
const $ = (id) => document.getElementById(id);
async function load(retry) {
  $("status").hidden = false;
  $("status").className = "";
  $("status").textContent = "Preparing your connection code…";
  $("codebox").hidden = true;
  try {
    const token = await shopify.idToken();
    const res = await fetch("/api/syncdock/session", {method: "POST", headers: {authorization: "Bearer " + token}});
    if (res.status === 401 && !retry) return load(true);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "SyncDock could not reach Shopify.");
    $("code").textContent = data.code;
    $("codebox").hidden = false;
    $("status").hidden = true;
    const label = PLANS[data.plan] || data.plan;
    $("plan").innerHTML = '<span class="plan"></span>';
    $("plan").firstChild.textContent = label;
    if (data.pricing_url) {
      const a = document.createElement("a");
      a.className = "btn"; a.href = data.pricing_url; a.target = "_top"; a.textContent = "Change plan";
      a.style.marginLeft = ".6rem";
      $("plan").appendChild(a);
    }
  } catch (e) {
    $("status").className = "err";
    $("status").textContent = (e && e.message) || "Something went wrong. Reload the page.";
  }
}
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("code").textContent); shopify.toast.show("Code copied"); }
  catch { shopify.toast.show("Select the code and copy it"); }
});
$("again").addEventListener("click", () => load(false));
load(false);
</script>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": `frame-ancestors https://${shop} https://admin.shopify.com;`,
    },
  });
};
