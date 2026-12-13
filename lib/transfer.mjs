const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SYSTEM = "11111111111111111111111111111111";
const ASSOCIATED_TOKEN = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const ALLOWED_METADATA = new Set([
  "ComputeBudget111111111111111111111111111111",
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
  "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
]);

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function isSignature(value) {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(value)) return false;
  let digits = 0n;
  for (const char of value) digits = digits * 58n + BigInt(BASE58.indexOf(char));
  const leadingZeros = value.match(/^1*/)[0].length;
  const nonzeroBytes = digits === 0n ? 0 : Math.ceil(digits.toString(16).length / 2);
  return leadingZeros + nonzeroBytes === 64;
}

function formatUnits(raw, decimals) {
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const fraction = (raw % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export class ReceiptError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function unsupported() {
  return new ReceiptError(422, "Use a transaction with one direct SOL or USDC transfer.");
}

export function parseTransfer(result, signature) {
  if (result === null) throw new ReceiptError(404, "This transaction could not be found on Solana mainnet.");
  const { blockTime, meta, slot, transaction } = result;
  if (!meta || !Number.isSafeInteger(blockTime) || blockTime <= 0 || !Number.isSafeInteger(slot)) {
    throw new ReceiptError(502, "Solana RPC did not return complete transaction details.");
  }
  if (meta.err !== null) throw new ReceiptError(422, "This transaction failed on-chain.");
  const { accountKeys, instructions } = transaction.message;
  if (transaction.signatures[0] !== signature) throw new ReceiptError(502, "Solana RPC returned a different transaction.");
  const paymentInstructions = instructions.filter((instruction) => !ALLOWED_METADATA.has(instruction.programId));
  const transferInstruction = paymentInstructions.at(-1);
  const accountSetup = paymentInstructions.length === 2 ? paymentInstructions[0] : null;
  if (!transferInstruction || paymentInstructions.length > 2
      || (accountSetup && accountSetup.programId !== ASSOCIATED_TOKEN)) throw unsupported();
  const { programId, parsed } = transferInstruction;
  const info = parsed?.info;
  if (!info || typeof info.source !== "string" || typeof info.destination !== "string" || info.source === info.destination) throw unsupported();

  const tx = { signature, blockTime, slot };
  const sourceIndex = accountKeys.findIndex(({ pubkey }) => pubkey === info.source);
  const destinationIndex = accountKeys.findIndex(({ pubkey }) => pubkey === info.destination);
  const setupIndex = accountSetup ? instructions.indexOf(accountSetup) : -1;
  if (sourceIndex < 0 || destinationIndex < 0 || meta.innerInstructions?.some(
    ({ index, instructions }) => index !== setupIndex && instructions.length > 0,
  )) throw unsupported();
  if (programId === SYSTEM && parsed.type === "transfer") {
    if (accountSetup || !Number.isSafeInteger(info.lamports) || info.lamports <= 0) throw unsupported();
    const receivedBefore = meta.preBalances?.[destinationIndex];
    const receivedAfter = meta.postBalances?.[destinationIndex];
    const recipientFee = destinationIndex === 0 ? meta.fee : 0;
    if (![receivedBefore, receivedAfter, recipientFee].every(Number.isSafeInteger)
        || BigInt(receivedAfter) - BigInt(receivedBefore) + BigInt(recipientFee) !== BigInt(info.lamports)) throw unsupported();
    return { ...tx, asset: "SOL", amount: formatUnits(BigInt(info.lamports), 9), sender: info.source, recipient: info.destination };
  }
  if (programId !== TOKEN || !["transfer", "transferChecked"].includes(parsed.type)) throw unsupported();

  const source = meta.preTokenBalances?.find(({ accountIndex }) => accountIndex === sourceIndex);
  const previousDestination = meta.preTokenBalances?.find(({ accountIndex }) => accountIndex === destinationIndex);
  const destination = meta.postTokenBalances?.find(({ accountIndex }) => accountIndex === destinationIndex);
  const raw = parsed.type === "transferChecked" ? info.tokenAmount?.amount : info.amount;
  if (source?.mint !== USDC || destination?.mint !== USDC
      || (parsed.type === "transferChecked" && (info.mint !== USDC || info.tokenAmount?.decimals !== 6))
      || source.uiTokenAmount?.decimals !== 6 || destination.uiTokenAmount?.decimals !== 6
      || typeof raw !== "string" || !/^[1-9][0-9]*$/.test(raw)) throw unsupported();
  if (accountSetup) {
    const setup = accountSetup.parsed;
    if (!["create", "createIdempotent"].includes(setup?.type)
        || setup.info?.account !== info.destination || setup.info?.mint !== USDC
        || !destination.owner || setup.info?.wallet !== destination.owner) throw unsupported();
  }
  const before = previousDestination?.uiTokenAmount?.amount ?? (accountSetup && !previousDestination ? "0" : null);
  const after = destination.uiTokenAmount?.amount;
  if ((previousDestination && previousDestination.mint !== USDC)
      || typeof before !== "string" || !/^\d+$/.test(before)
      || typeof after !== "string" || !/^\d+$/.test(after)
      || BigInt(after) - BigInt(before) !== BigInt(raw)) throw unsupported();
  if (source.owner && source.owner === destination.owner) throw unsupported();
  return {
    ...tx, asset: "USDC", amount: formatUnits(BigInt(raw), 6),
    sender: source.owner || info.source, recipient: destination.owner || info.destination,
    senderIsTokenAccount: !source.owner, recipientIsTokenAccount: !destination.owner,
    recipientTokenAccount: info.destination,
  };
}
