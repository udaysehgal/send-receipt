import { isSignature, parseTransfer, ReceiptError } from "../lib/transfer.mjs";
import { historicalPrice } from "../lib/price.mjs";

async function getTransaction(signature) {
  try {
    const response = await fetch(process.env.SOLANA_RPC_URL || "https://api.mainnet.solana.com", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 1 }],
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
    const data = await response.json();
    if (data.error || !("result" in data)) throw new Error("RPC error");
    return data.result;
  } catch {
    throw new ReceiptError(503, "Solana RPC is temporarily unavailable. Try again in a moment.");
  }
}

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.writeHead(405).end(JSON.stringify({ error: "Use GET." }));
    return;
  }
  const signature = new URL(req.url, "http://localhost").searchParams.get("tx");
  try {
    if (!isSignature(signature)) throw new ReceiptError(400, "Enter a valid Solana transaction signature.");
    const transfer = parseTransfer(await getTransaction(signature), signature);
    const price = await historicalPrice(transfer.asset, transfer.blockTime);
    res.setHeader("Cache-Control", price ? "public, max-age=300, s-maxage=3600" : "public, max-age=30, s-maxage=60");
    res.end(JSON.stringify({ ...transfer, price }));
  } catch (error) {
    const known = error instanceof ReceiptError;
    res.setHeader("Cache-Control", "no-store");
    res.writeHead(known ? error.status : 502).end(JSON.stringify({ error: known ? error.message : "The receipt could not be verified. Try again." }));
  }
}
