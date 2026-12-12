import assert from "node:assert/strict";
import test from "node:test";
import { historicalPrice } from "../lib/price.mjs";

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
