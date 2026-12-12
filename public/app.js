import { checkExpectedPayment } from "./match.js";

const form = document.querySelector("#lookup");
const input = document.querySelector("#signature");
const status = document.querySelector("#lookup-status");
const receipt = document.querySelector("#receipt");
const submit = form.querySelector("button[type=submit]");
const copy = document.querySelector("#copy");
const copyStatus = document.querySelector("#copy-status");
const matchDetails = document.querySelector("#payment-check");
const matchForm = document.querySelector("#match-form");
const matchStatus = document.querySelector("#match-status");
const expectedRecipient = document.querySelector("#expected-recipient");
const expectedAmount = document.querySelector("#expected-amount");
const explorer = "https://explorer.solana.com";
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const utc = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "long", timeZone: "UTC",
});

let activeRequest;
let receiptUrl;
let currentReceipt;

function dateAt(timestamp) {
  return utc.format(new Date(timestamp * 1000));
}

function externalLink(element, href, text) {
  element.href = href;
  element.textContent = text;
  element.target = "_blank";
  element.rel = "noopener noreferrer";
}

function formatUsd(value) {
  return value > 0 && value < 0.01 ? "under $0.01" : usd.format(value);
}

function showReceipt(data) {
  document.querySelector("#amount").textContent = data.amount;
  document.querySelector("#asset").textContent = data.asset;
  document.querySelector("#expected-asset").textContent = data.asset;
  const time = document.querySelector("#paid-at");
  time.textContent = dateAt(data.blockTime);
  time.dateTime = new Date(data.blockTime * 1000).toISOString();
  externalLink(document.querySelector("#verify"), `${explorer}/tx/${data.signature}`, "View transaction ↗");

  for (const party of ["sender", "recipient"]) {
    const address = data[party];
    const tokenAccount = data[`${party}IsTokenAccount`];
    const text = tokenAccount ? `${address} (token account)` : address;
    externalLink(document.querySelector(`#${party}`), `${explorer}/address/${address}`, text);
  }

  const price = data.price;
  const valuation = document.querySelector("#valuation");
  const source = document.querySelector("#price-source");
  source.replaceChildren();
  if (price) {
    valuation.textContent = `${formatUsd(Number(data.amount) * price.usd)} USD estimated at transfer time`;
    source.append("Price data by ");
    const link = document.createElement("a");
    externalLink(link, price.url, price.source);
    source.append(link, ` · ${dateAt(price.time)}`);
  } else {
    valuation.textContent = "Historical USD estimate unavailable";
  }
  receipt.hidden = false;
  currentReceipt = data;
}

async function lookUp(signature, updateLocation = true) {
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  receipt.hidden = true;
  receiptUrl = undefined;
  currentReceipt = undefined;
  copyStatus.textContent = "";
  matchStatus.textContent = "";
  matchDetails.open = false;
  matchForm.reset();
  status.textContent = signature ? "Checking Solana mainnet…" : "";
  if (!signature) {
    submit.disabled = false;
    return;
  }
  submit.disabled = true;
  const query = new URLSearchParams({ tx: signature });
  if (updateLocation && window.location.search !== `?${query}`) history.pushState(null, "", `?${query}`);

  try {
    const response = await fetch(`/api/receipt?${query}`, { signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    if (controller.signal.aborted) return;
    receiptUrl = new URL(`?${query}`, window.location.href).href;
    showReceipt(data);
    status.textContent = "";
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = error.message || "Could not find the receipt.";
  } finally {
    if (activeRequest === controller) submit.disabled = false;
  }
}

function loadLocation() {
  input.value = new URLSearchParams(window.location.search).get("tx") || "";
  void lookUp(input.value, false);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void lookUp(input.value.trim());
});
for (const button of document.querySelectorAll("#examples button")) {
  button.addEventListener("click", () => {
    input.value = button.dataset.tx;
    void lookUp(input.value);
  });
}
copy.addEventListener("click", async () => {
  const current = receiptUrl;
  if (!current) return;
  try {
    await navigator.clipboard.writeText(current);
    if (receiptUrl === current) copyStatus.textContent = "Receipt link copied.";
  } catch {
    if (receiptUrl === current) copyStatus.textContent = "Copy the receipt link from your address bar.";
  }
});
matchForm.addEventListener("input", () => { matchStatus.textContent = ""; });
matchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!currentReceipt) return;
  const result = checkExpectedPayment(currentReceipt, expectedRecipient.value.trim(), expectedAmount.value.trim());
  const matches = result.recipientMatches && result.amountMatches;
  matchStatus.dataset.match = matches ? "yes" : "no";
  if (result.error) {
    matchStatus.textContent = result.error;
  } else if (matches) {
    matchStatus.textContent = "Recipient and amount both match.";
  } else {
    const { recipientMatches, amountMatches } = result;
    const recipient = recipientMatches ? "Recipient matches." : "Recipient differs.";
    const amount = amountMatches ? "Amount matches." : "Amount differs.";
    matchStatus.textContent = `${recipient} ${amount}`;
  }
});

window.addEventListener("popstate", loadLocation);
loadLocation();
