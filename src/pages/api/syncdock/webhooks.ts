import type { APIRoute } from "astro";
import { verifyWebhook } from "../../../lib/syncdock";

export const prerender = false;

// One endpoint for app/uninstalled and the mandatory compliance topics
// (customers/data_request, customers/redact, shop/redact).
// This server keeps no store or customer data: tokens live in memory for at most an hour and
// order data goes straight from Shopify to the merchant's own Odoo, where the merchant controls it.
// So every topic is acknowledged after the signature check, and logged without personal data.
export const POST: APIRoute = async ({ request }) => {
  const raw = Buffer.from(await request.arrayBuffer());
  const app = verifyWebhook(raw, request.headers.get("x-shopify-hmac-sha256") || "");
  if (!app) return new Response("invalid signature", { status: 401 });
  const topic = request.headers.get("x-shopify-topic") || "unknown";
  const shop = request.headers.get("x-shopify-shop-domain") || "unknown";
  console.log("SyncDock webhook", topic, shop);
  return new Response(null, { status: 200 });
};
