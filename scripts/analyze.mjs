// analyze.mjs — DEEP winner analysis via a real rendered browser (beats curl on JS sites
// and beats getComputedStyle-sampling on coverage). Dumps:
//   - every @font-face (family + weight + style + src woff2 URLs)  -> to self-host the real faces
//   - a node-for-node DOM skeleton of <body> (tag.class + leading text), scripts/svg stripped
//   - a TYPE-SCALE CENSUS: every distinct (family|size|weight|tracking|case) combo actually used,
//     with an example tag/class/text + colour + count  -> the real role->type map, not a guess
//   - grid containers (grid-template-columns + gap)  -> real column counts
//   - container/side-padding of header + main + sections  -> real gutters/max-width
//
// Usage: node scripts/analyze.mjs <url> <outDir>
import { chromium } from "playwright";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const url = process.argv[2];
const outDir = process.argv[3] || ".";
if (!url) { console.error("usage: node scripts/analyze.mjs <url> <outDir>"); process.exit(1); }

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
});
const page = await ctx.newPage();
await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(() => page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {}));
await page.waitForTimeout(1500);
for (const label of ["Accept all", "ACCEPT ALL", "Accept", "I agree", "Allow all", "Got it"]) {
  try {
    const b = page.getByRole("button", { name: new RegExp(`^\\s*${label}\\s*$`, "i") });
    if (await b.first().isVisible({ timeout: 500 })) { await b.first().click({ timeout: 1000 }); break; }
  } catch { /* ignore */ }
}
await page.waitForTimeout(800);
// scroll to trigger lazy content
await page.evaluate(() => new Promise((r) => { let t = 0; const i = setInterval(() => { window.scrollBy(0, 800); t += 800; if (t > document.body.scrollHeight + 1600) { clearInterval(i); window.scrollTo(0, 0); r(); } }, 80); }));
await page.waitForTimeout(800);

const data = await page.evaluate(() => {
  const faces = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const r of Array.from(sheet.cssRules || [])) {
        if (r.type === CSSRule.FONT_FACE_RULE) {
          faces.push({
            family: r.style.getPropertyValue("font-family").replace(/["']/g, "").trim(),
            weight: r.style.getPropertyValue("font-weight"),
            style: r.style.getPropertyValue("font-style"),
            src: r.style.getPropertyValue("src"),
          });
        }
      }
    } catch { /* cross-origin */ }
  }

  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "PATH", "LINK", "META", "DEFS", "USE", "G"]);
  function skel(el, depth, lines, maxDepth) {
    if (depth > maxDepth) return lines;
    for (const c of Array.from(el.children)) {
      if (SKIP.has(c.tagName)) continue;
      const s = getComputedStyle(c);
      if (s.display === "none") continue;
      const cls = (c.getAttribute && c.getAttribute("class")) ? c.getAttribute("class").trim().split(/\s+/).slice(0, 3).join(".") : "";
      const own = Array.from(c.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").replace(/\s+/g, " ").slice(0, 34);
      lines.push("  ".repeat(depth) + c.tagName.toLowerCase() + (cls ? "." + cls : "") + (own ? `  "${own}"` : ""));
      skel(c, depth + 1, lines, maxDepth);
    }
    return lines;
  }
  const skeleton = skel(document.body, 0, [], 7).join("\n");

  // type census: distinct text styling combos actually rendered
  const census = {};
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    if (SKIP.has(el.tagName)) continue;
    const hasOwnText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (!hasOwnText) continue;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.fontSize) === 0) continue;
    const fam = s.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    const key = [fam, s.fontSize, s.fontWeight, s.letterSpacing, s.textTransform].join(" | ");
    if (!census[key]) {
      census[key] = {
        fontFamily: fam, fontSize: s.fontSize, fontWeight: s.fontWeight, lineHeight: s.lineHeight,
        letterSpacing: s.letterSpacing, textTransform: s.textTransform, color: s.color,
        egTag: el.tagName.toLowerCase(), egCls: (el.getAttribute("class") || "").slice(0, 40),
        egText: el.textContent.trim().replace(/\s+/g, " ").slice(0, 44), count: 0,
      };
    }
    census[key].count++;
  }
  const typeScale = Object.values(census).sort((a, b) => b.count - a.count);

  const grids = Array.from(document.querySelectorAll("*"))
    .filter((el) => getComputedStyle(el).display === "grid")
    .slice(0, 16)
    .map((el) => {
      const s = getComputedStyle(el);
      return { cls: (el.getAttribute("class") || "").slice(0, 50), cols: s.gridTemplateColumns, gap: s.gap, count: el.children.length };
    });

  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { sel, width: Math.round(r.width), maxWidth: s.maxWidth, padL: s.paddingLeft, padR: s.paddingRight, padTop: s.paddingTop };
  };
  const boxes = ["header", "main", "footer", "section", "main > div", "ul", "nav"].map(box).filter(Boolean);

  // images: aspect ratios of first ~10 imgs in main
  const imgs = Array.from(document.querySelectorAll("main img, body img")).slice(0, 12).map((im) => {
    const r = im.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), ratio: r.width && r.height ? +(r.width / r.height).toFixed(3) : null, alt: (im.alt || "").slice(0, 30) };
  });

  return { finalURL: location.href, faces, typeScale, grids, boxes, imgs, skeleton };
});

await browser.close();
await mkdir(outDir, { recursive: true }).catch(() => {});
await writeFile(path.join(outDir, "analyze.json"), JSON.stringify({ faces: data.faces, typeScale: data.typeScale, grids: data.grids, boxes: data.boxes, imgs: data.imgs, finalURL: data.finalURL }, null, 2), "utf8");
await writeFile(path.join(outDir, "skeleton.txt"), data.skeleton, "utf8");
console.log("finalURL:", data.finalURL);
console.log("faces:", data.faces.length, "| typeScale combos:", data.typeScale.length, "| grids:", data.grids.length);
console.log(JSON.stringify({ faces: data.faces, grids: data.grids, boxes: data.boxes }, null, 2));
