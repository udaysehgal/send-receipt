import assert from "node:assert/strict";
import test from "node:test";
import { recentTransfers } from "../lib/wallet.mjs";

const wallet = "85HSQaG9mfpStFvKLXMDuER8CwWnwLVLdiDMNGigwBgJ";
const other = "63DYdvzkujEBbDU8o6CczzXZoQRnCnjdcaadhb77kCzB";
const sigs = ["kvekUvcL8WnZkfdcu9PyN4VrkTxPeYoQyFJ7oKzq7tkdZGewiG7UNnNCSDva2ZpFVKDdfG5eCeMXCE24tjRgutS", "swap", "failed"];

function solTransfer(signature, source, destination, blockTime) {
  return {
    slot: 1, blockTime,
    meta: { err: null, innerInstructions: [], preBalances: [2_000_000_000, 0], postBalances: [1_499_995_000, 500_000_000], fee: 5000 },
    transaction: {
      signatures: [signature],
      message: {
        accountKeys: [{ pubkey: source }, { pubkey: destination }],
        instructions: [{ programId: "11111111111111111111111111111111", parsed: { type: "transfer", info: { source, destination, lamports: 500_000_000 } } }],
      },
    },
  };
}

test("lists the wallet's direct payments and skips other activity", async () => {
  const rpc = async (method) => {
    if (method === "getTokenAccountsByOwner") return { value: [] };
    if (method === "getSignaturesForAddress") {
      return [
        { signature: sigs[0], err: null, blockTime: 300 },
        { signature: sigs[1], err: null, blockTime: 200 },
        { signature: sigs[2], err: { InstructionError: [0, "Custom"] }, blockTime: 100 },
      ];
    }
    throw new Error(method);
  };
  const getTransaction = async (signature) => {
    if (signature === sigs[0]) return solTransfer(signature, other, wallet, 300);
    return { ...solTransfer(signature, other, wallet, 200), meta: { err: null, innerInstructions: [{ index: 0, instructions: [{}] }] } };
  };
  const result = await recentTransfers(wallet, { rpc, getTransaction });
  assert.equal(result.scanned, 2);
  assert.equal(result.unchecked, 0);
  assert.deepEqual(result.transfers, [{ signature: sigs[0], blockTime: 300, asset: "SOL", amount: "0.5", direction: "received", counterparty: other }]);
});

test("rejects input that is not an address", async () => {
  await assert.rejects(recentTransfers("not-an-address", { rpc: async () => ({}), getTransaction: async () => null }), /wallet address/);
});
