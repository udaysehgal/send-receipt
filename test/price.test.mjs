import assert from "node:assert/strict";
import test from "node:test";
import { historicalPrice } from "../lib/price.mjs";

test("prefers CoinGecko historical prices and ignores a later observation", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(url.hostname, /^(pro-)?api\.coingecko\.com$/);
    assert.equal(url.pathname, "/api/v3/coins/usd-coin/market_chart/range");
    return Response.json({ prices: [[1800000, 0.99], [1900000, 1.02], [1700000, 1.01]] });
  });
  assert.deepEqual(await historicalPrice("USDC", 1850), {
    time: 1800, usd: 0.99, source: "CoinGecko API", url: "https://www.coingecko.com/en/coins/usd-coin",
  });
});

test("selects a completed candle before the transfer when CoinGecko is unavailable", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.hostname !== "api.geckoterminal.com") return new Response(null, { status: 503 });
    return Response.json({ data: { attributes: { ohlcv_list: [
      [1800, 52, 52, 52, 52, 10],
      [900, 51, 51, 51, 51, 0],
      [0, 50, 50, 50, 50, 10],
    ] } } });
  });
  const price = await historicalPrice("SOL", 1850);
  assert.equal(price.source, "GeckoTerminal");
  assert.equal(price.time, 900);
  assert.equal(price.usd, 50);
  assert.equal(await historicalPrice("SOL", 10800), null);
});
