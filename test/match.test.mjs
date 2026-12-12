import assert from "node:assert/strict";
import test from "node:test";
import { checkExpectedPayment } from "../public/match.js";

const wallet = "So11111111111111111111111111111111111111112";
const tokenAccount = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const receipt = { asset: "USDC", amount: "9007199254.740999", recipient: wallet, recipientTokenAccount: tokenAccount };

test("checks precise amounts and accepts the destination wallet or token account", () => {
  for (const recipient of [wallet, tokenAccount]) {
    assert.deepEqual(checkExpectedPayment(receipt, recipient, "09007199254.740999"), {
      recipientMatches: true, amountMatches: true,
    });
  }
  assert.deepEqual(checkExpectedPayment(receipt, wallet, "9007199254.740998"), {
    recipientMatches: true, amountMatches: false,
  });
});

test("reports independent mismatches and rejects malformed inputs", () => {
  const other = "11111111111111111111111111111111";
  assert.deepEqual(checkExpectedPayment({ asset: "SOL", amount: "1", recipient: wallet }, other, "1.000000000"), {
    recipientMatches: false, amountMatches: true,
  });
  assert.ok(checkExpectedPayment(receipt, wallet, "0").error);
  assert.ok(checkExpectedPayment(receipt, wallet, "1.0000001").error);
  assert.ok(checkExpectedPayment(receipt, wallet, "1e3").error);
  assert.ok(checkExpectedPayment(receipt, "z".repeat(44), "1").error);
});
