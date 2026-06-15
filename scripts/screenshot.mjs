// screenshot.mjs — headless full-page capture for the website-cloner pipeline.
//
// Usage:
//   node scripts/screenshot.mjs --out <dir> --urls https://a.com https://b.com
//   node scripts/screenshot.mjs --out <dir> --urls "https://a.com,https://b.com"
//
// For every URL it writes <slug>-desktop.png (1440w) and <slug>-mobile.png (390w),
// full-page, into <dir>. Prints a JSON summary to stdout so the calling agent can
// read back the saved paths + any load failures. Designed to be run as its own
// process (so two capture agents never collide on one shared browser).

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";

function parseArgs(argv) {
  const out = { out: "screenshots", urls: [] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") {
      out.out = argv[++i];
    } else if (a === "--urls") {
      while (i + 1 < argv.length && !argv[i + 1].startsWith("--")) out.urls.push(argv[++i]);
    } else if (a.startsWith("http")) {
      out.urls.push(a);
    }
  }
  out.urls = out.urls
    .flatMap((u) => u.split(","))
    .map((u) => u.trim())
    .filter(Boolean);
  return out;
}

function slugify(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  } catch {
    return url.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40);
  }
}

async function dismissOverlays(page) {
  const labels = [
    "Accept all",
    "Accept",
    "I agree",
    "Agree",
    "Got it",
    "Allow all",
    "Accepter",
    "J'accepte",
    "Tout accepter",
  ];
  for (const label of labels) {
    try {
      const btn = page.getByRole("button", { name: new RegExp(`^\\s*${label}\\s*$`, "i") });
      if (await btn.first().isVisible({ timeout: 400 })) {
        await btn.first().click({ timeout: 1000 });
        break;
      }
    } catch {
      /* no such button — ignore */
    }
  }
}

// Scroll the whole page once to trigger lazy-loaded images, then return to top.
async function autoScroll(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let total = 0;
        const step = 600;
        const timer = setInterval(() => {
          window.scrollBy(0, step);
          total += step;
          if (total >= document.body.scrollHeight + 1200) {
            clearInterval(timer);
            window.scrollTo(0, 0);
            resolve();
          }
        }, 100);
      })
  );
}

async function capture(browser, url, outDir) {
  const result = { url, ok: false, files: [], error: null };
  const viewports = [
    { name: "desktop", width: 1440, height: 900, isMobile: false },
    { name: "mobile", width: 390, height: 844, isMobile: true },
  ];
  for (const vp of viewports) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
      userAgent: vp.isMobile
        ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        : undefined,
    });
    const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      await dismissOverlays(page);
      await autoScroll(page);
      await page.waitForTimeout(800);
      const file = path.join(outDir, `${slugify(url)}-${vp.name}.png`);
      await page.screenshot({ path: file, fullPage: true });
      result.files.push(file);
      result.ok = true;
    } catch (err) {
      result.error = String(err && err.message ? err.message : err);
    } finally {
      await ctx.close();
    }
  }
  return result;
}

async function main() {
  const { out, urls } = parseArgs(process.argv);
  if (urls.length === 0) {
    console.error("No URLs given. Use: --urls <url> [<url> ...]");
    process.exit(1);
  }
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = [];
  for (const url of urls) {
    results.push(await capture(browser, url, out));
  }
  await browser.close();
  console.log(JSON.stringify({ out, results }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
