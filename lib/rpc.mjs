import { ReceiptError } from "./transfer.mjs";

const RPC = () => process.env.SOLANA_RPC_URL || "https://api.mainnet.solana.com";

export async function rpc(method, params, timeout = 6000, attempts = 4) {
  for (let attempt = 1; attempt < attempts; attempt++) {
    try {
      return await call(method, params, timeout);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
    }
  }
  return call(method, params, timeout);
}

async function call(method, params, timeout) {
  try {
    const response = await fetch(RPC(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
    const data = await response.json();
    if (data.error || !("result" in data)) throw new Error("RPC error");
    return data.result;
  } catch {
    throw new ReceiptError(503, "Solana RPC is temporarily unavailable. Try again in a moment.");
  }
}

export function getTransaction(signature) {
  return rpc("getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 1 }]);
}
