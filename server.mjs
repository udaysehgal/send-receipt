import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import receipt from "./api/receipt.mjs";
import transfers from "./api/transfers.mjs";

const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/match.js", ["match.js", "text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
]);
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/receipt") return receipt(req, res);
  if (path === "/api/transfers") return transfers(req, res);
  const asset = assets.get(path);
  if (!asset) return res.writeHead(404).end();
  const [file, contentType] = asset;
  try {
    const body = await readFile(new URL(`./public/${file}`, import.meta.url));
    res.writeHead(200, { "Content-Type": contentType }).end(body);
  } catch {
    res.writeHead(500).end();
  }
});
const port = Number(process.env.PORT) || 3000;
server.listen(port, "127.0.0.1", () => console.log(`Send Receipt is running at http://localhost:${port}`));
