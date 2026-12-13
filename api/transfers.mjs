import { ReceiptError } from "../lib/transfer.mjs";
import { rpc, getTransaction } from "../lib/rpc.mjs";
import { recentTransfers } from "../lib/wallet.mjs";

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.writeHead(405).end(JSON.stringify({ error: "Use GET." }));
    return;
  }
  const wallet = new URL(req.url, "http://localhost").searchParams.get("wallet")?.trim();
  try {
    const result = await recentTransfers(wallet, { rpc, getTransaction });
    res.setHeader("Cache-Control", "public, max-age=20, s-maxage=30");
    res.end(JSON.stringify(result));
  } catch (error) {
    const known = error instanceof ReceiptError;
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(known ? error.status : 502).end(JSON.stringify({ error: known ? error.message : "Recent payments could not be loaded. Try again." }));
  }
}
