// extract-tokens.mjs — pull EXACT design tokens (computed CSS) from the winning site.
//
// Usage:
//   node scripts/extract-tokens.mjs --url https://winner.com --out runs/<run>/tokens.json
//
// Reads getComputedStyle from representative elements (body, h1-h3, p, nav, primary
// button, card, link), the most-used colours, the loaded font links / @font-face
// families, and the main container max-width. Writes tokens.json and echoes it.
// This is what turns the Sonnet vision pick into an EXACT clone (real hex + radius +
// font stacks) instead of an eyeballed approximation.

import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

async function main() {
  const url = arg("--url");
  const out = arg("--out", "tokens.json");
  if (!url) {
    console.error("Missing --url");
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page
    .goto(url, { waitUntil: "networkidle", timeout: 45000 })
    .catch(() => page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }));
  await page.waitForTimeout(1200);

  const tokens = await page.evaluate(() => {
    const pick = (el) => {
      if (!el) return null;
      const s = getComputedStyle(el);
      return {
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        letterSpacing: s.letterSpacing,
        color: s.color,
        backgroundColor: s.backgroundColor,
        borderRadius: s.borderRadius,
        boxShadow: s.boxShadow,
        padding: s.padding,
        textTransform: s.textTransform,
      };
    };
    const q = (sel) => document.querySelector(sel);

    const body = document.body;
    const h1 = q("h1");
    const h2 = q("h2");
    const h3 = q("h3");
    const p = q("p");
    const a = q("a");
    const nav = q("header") || q("nav");
    const btn = q('button, a[class*="btn"], a[class*="button"], [role="button"]');
    const card = q('[class*="card"], [class*="Card"], article');

    // Rough palette: most frequent non-transparent colours across the first elements.
    const palette = {};
    const all = Array.from(document.querySelectorAll("*")).slice(0, 800);
    for (const el of all) {
      const s = getComputedStyle(el);
      for (const key of ["color", "backgroundColor", "borderColor"]) {
        const v = s[key];
        if (v && v !== "rgba(0, 0, 0, 0)" && v !== "transparent") palette[v] = (palette[v] || 0) + 1;
      }
    }
    const topColors = Object.entries(palette)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 18)
      .map(([color, count]) => ({ color, count }));

    const fontLinks = Array.from(
      document.querySelectorAll('link[href*="font"], link[href*="fonts.googleapis"], link[href*="fonts.gstatic"]')
    ).map((l) => l.href);

    const families = new Set();
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules || [])) {
          if (rule.type === CSSRule.FONT_FACE_RULE) {
            families.add(rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim());
          }
        }
      } catch {
        /* cross-origin stylesheet — skip */
      }
    }

    let containerMax = null;
    for (const el of Array.from(
      document.querySelectorAll('main, [class*="container"], [class*="wrapper"], section > div')
    )) {
      const s = getComputedStyle(el);
      if (s.maxWidth && s.maxWidth !== "none") {
        containerMax = s.maxWidth;
        break;
      }
    }

    return {
      url: location.href,
      body: pick(body),
      h1: pick(h1),
      h2: pick(h2),
      h3: pick(h3),
      p: pick(p),
      link: pick(a),
      nav: pick(nav),
      button: pick(btn),
      card: pick(card),
      palette: topColors,
      fontLinks,
      fontFaceFamilies: Array.from(families),
      containerMaxWidth: containerMax,
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  });

  await browser.close();
  const resolved = path.resolve(out);
  await mkdir(path.dirname(resolved), { recursive: true }).catch(() => {});
  await writeFile(resolved, JSON.stringify(tokens, null, 2), "utf8");
  console.log(JSON.stringify(tokens, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
