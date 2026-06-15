// Mobile horizontal-overflow probe (ENGINEERING-RULES §8).
// Asserts the running build fills the viewport width with NO horizontal overflow
// at 320/360/390px. Run from the website-cloner root (resolves playwright there):
//   node scripts/overflow-probe.mjs --port 3215
// Exit code 1 if any width overflows. Ignores nodes inside overflow-x scroll
// containers (carousels are intentionally wider than the screen).
import { chromium } from "playwright";

const portArg = process.argv.indexOf("--port");
const port = portArg !== -1 ? process.argv[portArg + 1] : "3000";
const url = `http://localhost:${port}`;

const browser = await chromium.launch();
let failed = false;

for (const width of [320, 360, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 760 }, isMobile: true });
  await page.goto(url, { waitUntil: "networkidle" });
  const r = await page.evaluate(() => {
    const de = document.documentElement;
    const vw = de.clientWidth;
    const off = [];
    for (const el of document.querySelectorAll("*")) {
      let n = el.parentElement;
      let scroll = false;
      while (n) {
        const o = getComputedStyle(n).overflowX;
        if (o === "auto" || o === "scroll" || o === "hidden") { scroll = true; break; }
        n = n.parentElement;
      }
      if (!scroll && el.getBoundingClientRect().right > vw + 1) {
        off.push(el.tagName.toLowerCase() + "." + (el.className || "").toString().slice(0, 60));
      }
    }
    return { vw, body: document.body.scrollWidth, off: [...new Set(off)].slice(0, 12) };
  });
  const ok = r.body === r.vw && r.off.length === 0;
  if (!ok) failed = true;
  console.log(`${ok ? "OK " : "FAIL"} ${width}px  body=${r.body} vw=${r.vw}` +
    (r.off.length ? `\n     overflowing: ${r.off.join("\n     ")}` : ""));
  await page.close();
}

await browser.close();
if (failed) { console.error("OVERFLOW DETECTED — fix before shipping (§8)."); process.exit(1); }
console.log("No horizontal overflow at 320/360/390px.");
