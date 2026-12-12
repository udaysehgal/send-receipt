const POOL = "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
const COIN_ID = { SOL: "solana", USDC: "usd-coin" };
const POOL_TOKEN = { SOL: "base", USDC: "quote" };
const PRICE_MAX_AGE = 2 * 60 * 60;

function precedingSample(samples, timestamp) {
  let latest = null;
  for (const [time, usd] of samples) {
    if (!Number.isFinite(time) || !Number.isFinite(usd) || usd <= 0
        || time > timestamp || timestamp - time > PRICE_MAX_AGE) continue;
    if (!latest || time > latest.time) latest = { time, usd };
  }
  return latest;
}

async function json(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error(`Market data HTTP ${response.status}`);
  return response.json();
}

export async function historicalPrice(asset, timestamp) {
  const key = process.env.COINGECKO_API_KEY;
  const pro = Boolean(key) && process.env.COINGECKO_API_PLAN !== "demo";
  const origin = pro ? "https://pro-api.coingecko.com" : "https://api.coingecko.com";
  const headers = key ? { [pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key } : undefined;
  const historyUrl = new URL(`/api/v3/coins/${COIN_ID[asset]}/market_chart/range`, origin);
  historyUrl.search = new URLSearchParams({ vs_currency: "usd", from: String(timestamp - PRICE_MAX_AGE), to: String(timestamp) });
  try {
    const data = await json(historyUrl, headers);
    const sample = precedingSample(data.prices.map(([milliseconds, usd]) => [milliseconds / 1000, usd]), timestamp);
    if (sample) return { ...sample, source: "CoinGecko API", url: `https://www.coingecko.com/en/coins/${COIN_ID[asset]}` };
  } catch {
    // The public pool is an independent fallback with its own attribution.
  }

  const url = new URL(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${POOL}/ohlcv/minute`);
  url.search = new URLSearchParams({ aggregate: "15", limit: "10", before_timestamp: String(timestamp), currency: "usd", token: POOL_TOKEN[asset] });
  try {
    const data = await json(url);
    const sample = precedingSample(data.data.attributes.ohlcv_list
      .filter(([, , , , , volume]) => volume > 0)
      .map(([start, , , , close]) => [start + 900, close]), timestamp);
    if (sample) return { ...sample, source: "GeckoTerminal", url: `https://www.geckoterminal.com/solana/pools/${POOL}` };
  } catch {
    // A receipt can still prove the transfer without a price estimate.
  }
  return null;
}
