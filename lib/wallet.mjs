import { parseTransfer, ReceiptError } from "./transfer.mjs";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const isAddress = (value) => typeof value === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

// Recent SOL and USDC transfers that the wallet sent or received, newest first.
// USDC arrives at the wallet's token account, so its signatures are read too.
export async function recentTransfers(wallet, { rpc, getTransaction, limit = 8 }) {
  if (!isAddress(wallet)) throw new ReceiptError(400, "Enter a Solana wallet address.");
  const tokenAccounts = await rpc("getTokenAccountsByOwner", [wallet, { mint: USDC }, { encoding: "jsonParsed", commitment: "finalized" }]);
  const addresses = [wallet, ...(tokenAccounts?.value || []).slice(0, 2).map((account) => account.pubkey)];
  const lists = await Promise.all(addresses.map((address) =>
    rpc("getSignaturesForAddress", [address, { limit: 25, commitment: "finalized" }])));
  const seen = new Set();
  const candidates = lists.flat()
    .filter((entry) => entry && entry.err === null && !seen.has(entry.signature) && seen.add(entry.signature))
    .sort((a, b) => (b.blockTime || 0) - (a.blockTime || 0))
    .slice(0, 20);
  const transfers = [];
  let unchecked = 0;
  for (let i = 0; i < candidates.length && transfers.length < limit; i += 3) {
    const batch = await Promise.all(candidates.slice(i, i + 3).map(async ({ signature }) => {
      try {
        return parseTransfer(await getTransaction(signature), signature);
      } catch (e) {
        if (process.env.DEBUG_WALLET) console.error(signature, e.message);
        if (e?.status === 503) unchecked += 1; // RPC unavailable: say so instead of hiding it
        return null; // swaps, NFT mints and other activity are not payments
      }
    }));
    for (const transfer of batch) {
      if (!transfer) continue;
      const sent = transfer.sender === wallet;
      const received = transfer.recipient === wallet || transfer.recipientTokenAccount && addresses.includes(transfer.recipientTokenAccount);
      if (!sent && !received) continue;
      transfers.push({
        signature: transfer.signature,
        blockTime: transfer.blockTime,
        asset: transfer.asset,
        amount: transfer.amount,
        direction: sent ? "sent" : "received",
        counterparty: sent ? transfer.recipient : transfer.sender,
      });
    }
  }
  return { wallet, transfers: transfers.slice(0, limit), scanned: candidates.length, unchecked };
}
