const DECIMALS = { SOL: 9, USDC: 6 };
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function isAddress(address) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return false;
  let value = 0n;
  for (const character of address) value = value * 58n + BigInt(BASE58.indexOf(character));
  const significantBytes = value === 0n ? 0 : Math.ceil(value.toString(16).length / 2);
  return address.match(/^1*/)[0].length + significantBytes === 32;
}

function atomicUnits(amount, asset) {
  const decimals = DECIMALS[asset];
  const parts = /^(\d+)(?:\.(\d+))?$/.exec(amount);
  if (!parts || amount.length > 32) return null;
  const [, whole, fraction = ""] = parts;
  if (fraction.length > decimals) return null;
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

export function checkExpectedPayment(receipt, address, amount) {
  if (!isAddress(address)) return { error: "Enter a valid Solana recipient address." };
  const expected = atomicUnits(amount, receipt.asset);
  if (expected === null || expected === 0n) return { error: `Enter a positive ${receipt.asset} amount with up to ${DECIMALS[receipt.asset]} decimal places.` };
  return {
    recipientMatches: address === receipt.recipient || address === receipt.recipientTokenAccount,
    amountMatches: expected === atomicUnits(receipt.amount, receipt.asset),
  };
}
