import { isSignature, parseTransfer, ReceiptError } from "../lib/transfer.mjs";
import { historicalPrice } from "../lib/price.mjs";
import { getTransaction } from "../lib/rpc.mjs";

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
