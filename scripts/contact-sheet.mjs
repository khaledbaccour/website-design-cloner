// contact-sheet.mjs — render a labelled grid of pool-*.jpg into one PNG for quick review.
// Usage: node scripts/contact-sheet.mjs <imgDir> <outPng>
import { chromium } from "playwright";
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const dir = process.argv[2];
const out = process.argv[3] || "contact-sheet.png";
const files = (await readdir(dir)).filter((f) => /pool-\d+\.jpg$/.test(f)).sort();
const cells = files
  .map((f) => `<figure><img src="${f}"><figcaption>${f.replace(/pool-|\.jpg/g, "")}</figcaption></figure>`)
  .join("");
const html = `<!doctype html><meta charset="utf8"><style>
body{margin:0;background:#fff;font-family:Arial;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:6px}
figure{margin:0;position:relative}
img{width:100%;height:300px;object-fit:cover;display:block}
figcaption{position:absolute;left:0;bottom:0;background:#000;color:#fff;font-size:22px;font-weight:700;padding:2px 8px}
</style>${cells}`;
const sheet = path.join(dir, "_sheet.html");
await writeFile(sheet, html, "utf8");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
await page.goto("file:///" + sheet.replace(/\\/g, "/"));
await page.waitForTimeout(1000);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log("wrote", out, "with", files.length, "images");
