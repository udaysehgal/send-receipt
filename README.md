# Send Receipt

Turn a finalized Solana payment into a link the recipient can open and verify. Paste your wallet address, or connect a wallet, to pick a payment from your recent SOL and USDC transfers. You don't need to find a transaction signature. The receipt shows the exact token amount, sender, recipient, transaction time, and a historical USD estimate with its source. Recipients can compare the on-chain destination and amount with the payment details they expected. The check runs entirely in the browser.

## Run locally

Requires Node.js 22 or newer. There are no package dependencies.

```sh
cp .env.example .env.local
npm start
```

Open http://localhost:3000 and try either transaction example. The app uses CoinGecko's public price endpoint by default. For authenticated CoinGecko access, add your key to `.env.local` and set `COINGECKO_API_PLAN` to `pro` or `demo`. The included Vercel configuration serves the static app and the server-side receipt endpoint.

```sh
npm test
```

## How CoinGecko API is used

The server requests USD history from CoinGecko’s `/coins/{id}/market_chart/range` endpoint for the transferred asset. The receipt shows the most recent prior observation within two hours of the payment. The public GeckoTerminal feed for an Orca SOL/USDC pool provides an attributed fallback, using only complete 15-minute candles with observed trading. When no qualifying sample is available, the receipt shows the exact token amount and leaves the fiat estimate unavailable.

## How Solana is used

The backend reads finalized transactions from mainnet through `getTransaction`. For a wallet address it reads recent signatures for the wallet and its USDC token accounts with `getSignaturesForAddress`, decodes each one, and lists only the direct payments that the wallet sent or received. Connecting a browser wallet only reads its public address; nothing is signed. It decodes one direct System Program SOL transfer or one canonical SPL USDC transfer and compares the amount with the recipient's recorded balance increase. If a SOL recipient also paid the network fee, the check accounts for that fee separately. For USDC the receipt uses the token account owners recorded in the transaction when available. The share link stores the public transaction signature. Opening it reconstructs the receipt from chain and market data.

Supported receipts cover standalone transfers with optional Compute Budget and Memo instructions. A USDC transfer can also create its recipient’s associated token account in the same transaction. Swap, failed, and bundled transactions return an explanation. Solana RPC access can be configured through `SOLANA_RPC_URL`.

## Screenshots

![SOL receipt and payment match on desktop](docs/sol-receipt.png)

![USDC receipt on mobile](docs/usdc-receipt.png)

## Long Tail Consumer Apps

The shareable receipt, transfer decoder, price integration and payment check were built during the Dec 1–15, 2026 hackathon window. The SOL example is a public transfer from [Solana mainnet](https://explorer.solana.com/tx/3VGxmeLSD7V6VUCuYTMoTJQYvKKNPibV2RuPJ9YSCQTHddQrEsHWfFWSZb7FMyjQVZNhGiBVKPJPwq16nJLxXLWJ). The USDC example was documented by [Rugsight](https://rugsight.rugsight.workers.dev/blog/how-to-read-a-solana-transaction) and verified separately against Solana RPC.
