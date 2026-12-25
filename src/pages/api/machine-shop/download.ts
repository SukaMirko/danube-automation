import type { APIRoute } from "astro";
import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { kit } from "../../../data/machineShop";

export const prerender = false;

// Broji preuzimanja: vreme, izvor i vrsta programa. Bez IP adrese i bez kolacica.
export const GET: APIRoute = async ({ request, url }) => {
  const dir = process.env.LEADS_DIR?.trim() || "/data";
  const record = {
    time: new Date().toISOString(),
    version: kit.version,
    from: (url.searchParams.get("from") || "").slice(0, 60),
    agent: (request.headers.get("user-agent") || "").slice(0, 200),
  };
  try {
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, "downloads.jsonl"), JSON.stringify(record) + "\n", { encoding: "utf8", mode: 0o600 });
  } catch (error) {
    console.error("Download not counted:", error instanceof Error ? error.message : error, JSON.stringify(record));
  }
  return new Response(null, { status: 302, headers: { location: kit.file, "cache-control": "no-store" } });
};

export const HEAD: APIRoute = () =>
  new Response(null, { status: 302, headers: { location: kit.file, "cache-control": "no-store" } });
