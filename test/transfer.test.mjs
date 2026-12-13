import assert from "node:assert/strict";
import test from "node:test";
import { isSignature, parseTransfer } from "../lib/transfer.mjs";

const signature = "kvekUvcL8WnZkfdcu9PyN4VrkTxPeYoQyFJ7oKzq7tkdZGewiG7UNnNCSDva2ZpFVKDdfG5eCeMXCE24tjRgutS";
const system = "11111111111111111111111111111111";
const splToken = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function transaction(instruction) {
  return {
    slot: 480000000,
    blockTime: 1797000000,
    meta: { err: null, innerInstructions: [], preBalances: [2000000000, 0], postBalances: [999994999, 1000000001], fee: 5000 },
    transaction: {
      signatures: [signature],
      message: {
        accountKeys: [{ pubkey: "source" }, { pubkey: "destination" }],
        instructions: [instruction],
      },
    },
  };
}

const sol = {
  programId: system,
  parsed: { type: "transfer", info: { source: "source", destination: "destination", lamports: 1000000001 } },
};

test("validates signatures as base58-encoded 64-byte values", () => {
  assert.ok(isSignature(signature));
  assert.equal(isSignature("z".repeat(88)), false);
  assert.equal(isSignature("2".repeat(64)), false);
  assert.equal(isSignature("0".repeat(88)), false);
});

test("preserves one-lamport precision", () => {
  assert.equal(parseTransfer(transaction(sol), signature).amount, "1.000000001");
});

test("uses finalized token account ownership and canonical USDC mint", () => {
  const tx = transaction({
    programId: splToken,
    parsed: { type: "transferChecked", info: {
      source: "source", destination: "destination", mint: usdc,
      tokenAmount: { amount: "9007199254740999", decimals: 6 },
    } },
  });
  const balance = (accountIndex, owner, amount) => ({ mint: usdc, accountIndex, owner, uiTokenAmount: { decimals: 6, amount } });
  tx.meta.preTokenBalances = [balance(0, "payer", "9007199254740999"), balance(1, "payee", "7")];
  tx.meta.postTokenBalances = [balance(1, "payee", "9007199254741006")];
  const receipt = parseTransfer(tx, signature);
  assert.equal(receipt.amount, "9007199254.740999");
  assert.equal(receipt.sender, "payer");
  assert.equal(receipt.recipient, "payee");
  tx.meta.postTokenBalances[0].uiTokenAmount.amount = "9007199254741005";
  assert.throws(() => parseTransfer(tx, signature), { status: 422 });
  tx.meta.postTokenBalances[0].uiTokenAmount.amount = "9007199254741006";
  tx.meta.preTokenBalances.pop();
  const setup = {
    programId: "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    parsed: { type: "createIdempotent", info: { account: "destination", mint: usdc, wallet: "payee" } },
  };
  tx.transaction.message.instructions.unshift(setup);
  tx.meta.innerInstructions = [{ index: 0, instructions: [{ programId: splToken }] }];
  tx.meta.postTokenBalances[0].uiTokenAmount.amount = "9007199254740999";
  assert.equal(parseTransfer(tx, signature).amount, "9007199254.740999");
  setup.parsed.info.wallet = "someone-else";
  assert.throws(() => parseTransfer(tx, signature), { status: 422 });
  setup.parsed.info.wallet = "payee";
  tx.meta.postTokenBalances[0].mint = "other";
  assert.throws(() => parseTransfer(tx, signature), { status: 422 });
});

test("rejects partial receipts for bundled, nested, or failed transactions", () => {
  const bundled = transaction(sol);
  bundled.transaction.message.instructions.push(sol);
  assert.throws(() => parseTransfer(bundled, signature), { status: 422 });
  const nested = transaction(sol);
  nested.meta.innerInstructions.push({ index: 0, instructions: [sol] });
  assert.throws(() => parseTransfer(nested, signature), { status: 422 });
  const failed = transaction(sol);
  failed.meta.err = { InstructionError: [0, "GenericError"] };
  assert.throws(() => parseTransfer(failed, signature), { status: 422 });
  const mismatch = transaction(sol);
  mismatch.meta.postBalances[1] -= 1;
  assert.throws(() => parseTransfer(mismatch, signature), { status: 422 });
});
