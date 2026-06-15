---
name: website-cloner-engineering-rules
description: Strict, non-negotiable build conventions for every front-only clone the website-cloner produces. The build phase MUST read this file before writing a single line of code.
---

# ENGINEERING-RULES — read this before building

> These rules are a **hard gate**. Phase 5 of `CLONE-AGENT.md` must read this file first and follow it exactly. The clone is judged on visual fidelity **and** on obeying these rules. A build that ships with `any`, a client-component homepage, or hex literals scattered in JSX is a failed build even if it looks right.

The output is a **front-only marketing site**: no backend, no API routes, no database, no auth, no server actions, no forms that submit anywhere real (CTA buttons link to `mailto:` / `tel:` / anchor scroll, or a placeholder `#`). Everything renders from typed static content.

---

## 1. Stack (pinned)

| Thing | Version / choice |
|---|---|
| Framework | **Next.js 16**, App Router |
| Runtime | React 19 |
| Language | **TypeScript**, `strict` |
| Styling | **Tailwind CSS v4** (CSS-first config, `@theme` in the global stylesheet — no `tailwind.config.ts` needed) |
| Components | **shadcn/ui** (CLI v4) |
| Package manager | npm |
| Layout root | `app/` at project root — **no `src/` directory** |

Scaffold command (Phase 5 runs this in `builds/<client-slug>/`):

```bash
npx create-next-app@latest <client-slug> --typescript --tailwind --app --eslint --no-src-dir --import-alias "@/*"
cd <client-slug>
npx shadcn@latest init      # pick base color + radius to match tokens.json (see §6)
```

> **Tailwind v4 + shadcn note:** for Tailwind v4 leave the `tailwind` config path **blank** in `components.json`. Theme lives in `app/globals.css` under `@theme`, not in a JS config.

---

## 2. Server / Client boundary (the rule people get wrong)

- **Server Components are the default.** Do **not** put `"use client"` at the top of a file unless that exact file needs interactivity.
- `"use client"` is allowed **only** for: React hooks (`useState`/`useEffect`/`useRef`/etc.), event handlers (`onClick`, `onSubmit`), browser APIs (`window`, `localStorage`, `IntersectionObserver`), or client-only libs (animation, carousels).
- **Push `"use client"` to the leaves.** A page or section stays a Server Component; only the small interactive piece (a mobile-menu toggle, an accordion, a carousel) is a Client Component. Never convert a whole page to client just to use one hook.
- `"use server"` is for Server Actions only. This build has **no** Server Actions → `"use server"` should not appear anywhere.
- Pass data **down** from server to client components via props (serializable only). Never import a server-only module into a client component.

## 3. Next.js 16 specifics (changed from older versions — do not regress)

- **`params` and `searchParams` are Promises.** `await` them. Synchronous access was removed in 16.
  ```tsx
  export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    // ...
  }
  ```
- **Caching is explicit (dynamic by default).** Marketing pages here are static — let them be static; do not add data fetching. If a value is ever cached, use the `use cache` directive deliberately. Do not rely on the old implicit caching model.
- The middleware file is renamed to **`proxy.ts`**. This build needs neither — do not add one.
- Use `next/font` (e.g. `next/font/google`) for fonts — never a raw `<link>` to Google Fonts in JSX.
- Use `next/image` for all raster images (explicit `width`/`height` or `fill` + sized parent). Prefer `avif`/`webp`.

## 4. TypeScript

- `strict: true` and add **`noUncheckedIndexedAccess: true`** to `tsconfig.json`.
- **No `any`. Ever.** If a type is unknown, use `unknown` and narrow. No `as any`, no `// @ts-ignore` (use `// @ts-expect-error` with a reason only if truly unavoidable).
- Exported functions and components have explicit return types where it aids clarity; props are always typed.
- Use `type` aliases for component props (`type HeroProps = { ... }`). Avoid `interface` unless extending.
- Avoid non-null `!`. Narrow instead. Avoid enums — use `as const` union types.

## 5. Architecture & folders

```
<client-slug>/
├── app/
│   ├── layout.tsx          # root layout: fonts, <body>, metadata, global providers
│   ├── page.tsx            # home — composes section components, thin
│   ├── globals.css         # Tailwind v4 @theme + design-token CSS vars
│   ├── (other routes)/     # only if the brief needs more pages; each thin
│   ├── loading.tsx         # optional
│   └── not-found.tsx       # optional
├── components/
│   ├── ui/                 # shadcn primitives (Button, Card, …) — restyled to tokens
│   └── sections/           # composed page sections: Navbar, Hero, FeatureGrid, CTA, Footer…
├── lib/
│   ├── utils.ts            # cn() from shadcn + small helpers
│   └── content/            # TYPED static content (the client's copy) — see §7
├── public/                 # images, logo, og image
└── tsconfig.json / components.json / package.json
```

- `app/` holds **routes only** — keep `page.tsx` thin (it composes `components/sections/*`).
- Reusable, dumb, presentational pieces → `components/ui/`. Page-specific composed blocks → `components/sections/`.
- No business logic in components beyond rendering. Data lives in `lib/content/`.
- One component per file, named the same as the file (`Hero.tsx` → `export function Hero`).

## 6. Styling & design tokens (fidelity lives here)

> **HARD RULE — the clone WEARS the winner's skin; it is not a brand recolour.** Use the winning
> site's *real* palette, fonts and radius. The client supplies **content and assets only** (logo,
> covers, copy, PDF). Do **not** swap the winner's accent for the client's brand colour, warm a
> white ground to cream, or substitute a different "on-brand" typeface — that is a **FAILED clone**
> even if it looks nice, because the user can see it is not the reference. At most one whisper of
> brand, and only if it does not move the look off the winner; when unsure, stay faithful to the
> winner. (Real case: a Yale-Review clone re-skinned to cream + gold + Fraunces was rejected on
> sight — "not even remotely close … neither the fonts, nor the colors.")
>
> **HARD RULE — derive tokens from the winner's CODEBASE, not from the screenshot.**
> `getComputedStyle` (extract-tokens.mjs) samples a few elements and misses section-band colours,
> the real display face, and the radius scale. After picking the winner, pull its real CSS:
> ```bash
> curl -s -A "Mozilla/5.0" <winner-url> -o w.html           # find the stylesheet <link> href(s)
> curl -s -A "Mozilla/5.0" <css-url> -o w.css               # then mine ground-truth values:
> grep -oiE "#[0-9a-f]{3,6}" w.css | sort | uniq -c | sort -rn      # palette (most-used hex)
> grep -oiE "border-radius:[^;}]+|box-shadow:[^;}]+" w.css | sort -u # radius + shadow
> grep -oiE "font-family:[^;}]+|@font-face" w.css | sort -u          # real display + body faces
> ```
> Use those values verbatim in `@theme`/CSS vars; pick the nearest **licensed Google** substitute
> for any proprietary face (note it in `NOTES.md`). Reconcile with `tokens.json` — the codebase wins.
>
> **HARD RULE — infer EVERYTHING from the codebase, including which font maps to which ROLE.**
> Do not assume. Read the winner's CSS and map each text role to the *actual* declared
> font-family + weight + size + line-height + letter-spacing + case + colour: masthead, headline,
> deck/sub, eyebrow/kicker, section-title, byline, body, nav, button, link. Then replicate those
> rules (substituting only the proprietary font files). Grep the real selectors:
> ```bash
> grep -oiE "@font-face\{[^}]*\}" w.css            # every face + the weights it ships (100…900)
> grep -oE "[^{}]*\{[^{}]*font-family:<Face>[^{}]*\}" w.css   # which selectors use each face
> grep -oE "\.(display|heading|eyebrow|tag|btn|nav)[^{}]*\{[^{}]*\}" w.css   # role classes + metrics
> ```
> **Do not default to a serif display just because it is a "journal".** Real case: The Yale Review's
> headlines are a *heavy geometric sans* (Averta **900**), decks are the same sans at **weight 100**;
> the only serif (Yale New) is a minor italic accent, and the outlined masthead is its own *outline*
> typeface (GT Cinetype Outline) — not a serif and not a text-stroke guess. Section titles + links +
> buttons are the accent colour (Yale blue **#007db6**); buttons are uppercase weight-900 outline/fill
> at radius .25rem; container max-width is 67.5rem. Every one of those is a value read from the CSS,
> not eyeballed from a screenshot. Build to the numbers.
>
> **Match the exact font SIZES, not just the family/weight.** Read the `font-size` (rem/px) for
> every role from the CSS and use it — do not shrink or approximate. The masthead especially: Yale's
> homepage wordmark is `.display-logo` **5.5rem (≈88px)** spanning the row, NOT the 3.125rem
> `.nav-logo` — sizing the wordmark at 50px instead of 88px is an instant tell. Headlines, decks,
> eyebrows, buttons: each gets the winner's literal size. When you clamp for responsiveness, the
> desktop max must equal the winner's value.
>
> **Use the winner's ACTUAL font FILES — a "nearest Google substitute" is the last resort, not the
> default.** The `@font-face` blocks point at the real woff2 (e.g. `/fonts/averta-*.woff2`,
> `/fonts/GT-Cinetype-Outline-Small.woff2`). Download them and self-host via `next/font/local`:
> ```bash
> mkdir -p app/fonts && for f in <names>; do curl -s -A "Mozilla/5.0" <winner>/fonts/$f.woff2 -o app/fonts/$f.woff2; done
> # verify each starts with the woff2 magic "wOF2"
> ```
> Substitutes have different letterforms (Hanken's 'a'/'y' ≠ Averta's) and the user WILL see it
> ("the fonts you used are different from the fonts on the website"). Only fall back to a Google font
> if the file genuinely can't be fetched, and note it in `NOTES.md`. (These are proprietary faces;
> self-hosting a clone is the client's call — keep the repo private.)
>
> **HARD RULE — clone the winner's PAGE STRUCTURE node-for-node, not just its tokens.** Fetch the
> winner's HTML and read its DOM, then rebuild THAT skeleton and pour the client's content into the
> same slots. Replicate: section order, the grid (column count + spans), each cell's component
> anatomy (eyebrow / headline / deck / byline / image position), the masthead+nav header, the
> sidebar, the colored bands, the footer. A different composition with the right colours is still a
> **reject** ("Why am I having another, totally different structure?").
> ```bash
> curl -s -A "Mozilla/5.0" <winner-url> -o w.html
> # strip <script>/<style>/<svg>, then print an indented tag.class skeleton of <main> to read the layout
> ```
> Yale example: fixed masthead + nav between two blue rules; an **8-column grid** (`col-span-6` lead
> story + `col-span-2` sidebar of mini-stories, divided by a vertical blue rule); sections split by
> blue top-rules; a light-blue subscribe bar; footer link-columns. Map content to those exact slots
> (latest issue → lead story; manifesto/founder → sidebar minis; issue articles → story rows; covers
> → archive strip). Screenshot AND read the HTML — both.
>
> **HARD RULE — buttons: replicate the winner's EXACT button shape; NEVER default to a pill.**
> "Rounded pill" is the #1 AI tell and an instant reject when the winner's buttons are square. Do
> **not** assume — grep the winner's real button class(es) in its CSS for `border-radius`, padding,
> border, colour, font, and `text-transform`, and reproduce all of them. If the class declares **no**
> `border-radius`, the corners are **0 = rectangular** — build a sharp rectangle, never `rounded-*`
> / `rounded-full`. Only use a pill if the CSS actually says so (`border-radius: 9999px`/`2em`/`50px`).
> ```bash
> grep -oiE "\.(btn|button|cta|stroked|flat)[a-z]*[^{]*\{[^}]*\}" w.css | sort -u   # find button rules
> grep -oiE "<buttonClass>[^{]*\{[^}]*(radius|padding|border|font|text-transform)[^}]*\}" w.css
> ```
> Real case (Zuma clone): Zuma's `.flatButton`/`.strokedButton` are **rectangular** — `1px solid
> #489cca` border, **uppercase** EuropaGroteskNo2SHBold 14px, `padding:13px 15px`, **no radius**.
> The first build shipped rounded-full lowercase pills with a white border → rejected on sight
> ("their buttons are rectangular, ours are round"). Border colour, case, AND radius were all wrong
> because they were eyeballed/assumed instead of grepped. Read the button class; build to its values.

- Tokens come from the run's `tokens.json` (extracted from the winning site) and the Sonnet `design-dna.md`. Map them into `app/globals.css` `@theme` and shadcn CSS vars **once**:
  - colours → `--background`, `--foreground`, `--primary`, `--accent`, `--muted`, `--card`, `--border` (use the winner's real hex/oklch from `tokens.json.palette`).
  - radius → shadcn `--radius` set to the winner's `card.borderRadius` / `button.borderRadius`.
  - fonts → `next/font` families matching `tokens.json.fontFaceFamilies` (fall back to the nearest Google Font if the winner uses a licensed font; record the substitution in a `NOTES.md`).
  - shadows, spacing rhythm, container max-width → CSS vars / Tailwind theme.
- **No raw hex / rgb / px font-size literals in components.** Reference tokens (`bg-primary`, `text-foreground`, `rounded-[var(--radius)]`, `font-display`). One source of truth.
- Match the winner's **type scale** (h1→body sizes + line-heights + weights + letter-spacing from `tokens.json`), **card style** (radius + shadow + border + padding), and **image-stacking** patterns (overlap, grid, bento, masonry) described in `design-dna.md`.
- Utility-first Tailwind. Use `cn()` for conditional classes. No CSS-in-JS, no styled-components.

## 7. Content (front-only)

- All client copy is typed data in `lib/content/` (e.g. `home.ts` exporting `const home = { hero: {...}, features: [...], … } satisfies HomeContent`).
- Components import and render that data. Changing copy = editing one typed file.
- CTAs: `mailto:`, `tel:`, or in-page anchor. No network calls. No form backends.
- Use the **client's** brand name, copy, and (placeholder if absent) imagery. **Never** embed the reference site's logo, photographs, or copy — clone the *design system*, not the assets. Note any placeholder assets in `NOTES.md`.

## 8. Accessibility & quality

- Semantic HTML (`header`/`nav`/`main`/`section`/`footer`/`h1`…`h3` in order). One `<h1>` per page.
- Every image has meaningful `alt` (empty `alt=""` for decorative). Visible focus states. AA contrast (verify text-on-background against `tokens.json` colours).
- Responsive: build mobile-first; verify against both the desktop and mobile screenshots of the winner.
- Metadata: `export const metadata` in `layout.tsx`/`page.tsx` with title, description, OG image.

> **HARD RULE — mobile must NEVER overflow horizontally, and the page must fill the viewport width
> exactly. Zero side-scroll, zero pinch-zoom.** A build whose hero (or any band) is stretched, clipped
> on the right, off-centre, or "over-filling the screen" on a phone is a **FAILED build** even if it
> compiles and looks right on desktop. (Real case: a clone shipped with the hero headline + search
> bar bleeding past the right edge on a 360px Android — "over stretched and overflowing on the right
> and not centered.") Lock it down at three levels — all three are required:
> 1. **Viewport meta** — in `app/layout.tsx` export a `Viewport` that pins device width and blocks zoom:
>    ```tsx
>    import type { Viewport } from "next";
>    export const viewport: Viewport = {
>      width: "device-width", initialScale: 1, minimumScale: 1, maximumScale: 1, userScalable: false,
>    };
>    ```
> 2. **Global overflow clamp** — `html` and `body` get `width:100%; max-width:100%; overflow-x:hidden`
>    (set in `globals.css` AND as `overflow-x-hidden` classes on `<html>`/`<body>` in the layout).
>    The body flex column's children get `min-w-0` so a wide child can't push the column wider.
> 3. **No fixed widths wider than the smallest phone (320px).** Every full-bleed element is `w-full`
>    with a `max-w-[…]` cap (never a bare `w-[820px]`). Text inputs in a flex row are `min-w-0 flex-1`
>    so they shrink. Carousels/tracks that are intentionally wider than the screen MUST live inside an
>    `overflow-x-auto`/`-clip` scroll container so they never widen the page itself.
>
> **Verify it, do not assume it.** Probe the running build at 320 / 360 / 390px with Playwright and
> assert `document.body.scrollWidth === viewport width` and that no element (outside an `overflow-x`
> scroll container) extends past the right edge. This probe is part of the §9 gate — a build that
> fails it is not shippable. The committed `scripts/overflow-probe.mjs` does exactly this — run
> `node scripts/overflow-probe.mjs --port <port>` from the website-cloner root with the dev server up:
> ```js
> // scripts/overflow-probe.mjs (run from the website-cloner root so it resolves playwright)
> import { chromium } from "playwright";
> const b = await chromium.launch();
> for (const w of [320, 360, 390]) {
>   const p = await b.newPage({ viewport: { width: w, height: 760 }, isMobile: true });
>   await p.goto("http://localhost:<port>", { waitUntil: "networkidle" });
>   const r = await p.evaluate(() => {
>     const de = document.documentElement, vw = de.clientWidth, off = [];
>     document.querySelectorAll("*").forEach((el) => {
>       let n = el.parentElement, scroll = false;
>       while (n) { const o = getComputedStyle(n).overflowX;
>         if (o === "auto" || o === "scroll" || o === "hidden") { scroll = true; break; } n = n.parentElement; }
>       if (!scroll && el.getBoundingClientRect().right > vw + 1) off.push(el.tagName + "." + el.className);
>     });
>     return { vw, body: document.body.scrollWidth, off: [...new Set(off)].slice(0, 10) };
>   });
>   console.log(JSON.stringify(r));        // body MUST equal vw and off MUST be []
>   await p.close();
> }
> await b.close();
> ```

## 9. Quality gate (must pass before commit / push)

```bash
npx tsc --noEmit        # zero type errors, zero `any`
npm run lint            # eslint clean
npm run build           # next build succeeds
node scripts/overflow-probe.mjs --port <port>   # mobile overflow gate (§8): "No horizontal overflow" at 320/360/390
```

If any of these fails, **fix it before pushing** — never commit a red build, and never ship a build
that overflows on mobile. (Phase 6 of `CLONE-AGENT.md` enforces this.)

## 10. Visual-fidelity gate (the clone must LOOK like the winner — mandatory, blocking)

> **THE WHOLE POINT.** A green `tsc`/`lint`/`build` proves the code compiles, **not** that the clone
> looks like the reference. The deliverable is judged by eye, side-by-side, against the real site.
> "It compiles and uses the right colours" is **not** done. The standard is: drop a screenshot of the
> winner next to a screenshot of the build and a stranger cannot tell which sections were rebuilt.
> (Real case: a Kingspan clone passed the code gate but the header, hero overlay, search bar, carousel
> band, tabs, and product cards were all visibly wrong — "not remotely close … you did not copy shit."
> Cause: it was built from prose memory, never screenshot-compared to the reference. This gate exists
> so that never ships again.)

**This is a hard, blocking gate. Do all four steps. Do not skip because the build "looks fine" — you
are the worst judge of your own build; only the side-by-side tells the truth.**

**Step A — Slice the winner BEFORE writing any section.** Capture the winner's full-page desktop
screenshot (`scripts/screenshot.mjs` already produces `<slug>-desktop.png`) and cut it into
section-height slices so each band is legible at real resolution:
```bash
# split the tall PNG into ~1400px-tall slices (one per visual section) with PIL
python -c "from PIL import Image; im=Image.open('runs/<run>/screenshots/<winner>-desktop.png'); w,h=im.size; [im.crop((0,y,w,min(y+1400,h))).save(f'runs/<run>/slices/slice-{i}.png') for i,y in enumerate(range(0,h,1400))]"
```
`Read` every slice. For each section write down its anatomy from the PIXELS: is the header transparent
over the hero or a solid sticky bar? is the hero overlay a neutral dark scrim or a colour tint? is the
search field squared or a full pill? is the band full-bleed colour or white? are the cards bordered
with a coloured top-strip or borderless? alignment (left vs centred), the scroll cue, the arrows. Build
each `components/sections/*` to that written anatomy, not to a vibe.

**Step B — Screenshot the BUILD at the winner's width.** After the section components exist, run the
dev server and capture the clone full-page at the same viewport the winner was shot at (1440w):
```bash
node scripts/screenshot.mjs --out runs/<run>/clone-check --urls http://localhost:<port>
```

**Step C — Compare slice-for-slice and list every mismatch.** Slice the clone screenshot the same way
and `Read` clone-slice **next to** winner-slice for each section. For every section name the
differences explicitly (header style, overlay, search shape, band colour, card anatomy, alignment,
type scale, spacing). If reads are rejected for image size, downscale to ≤1000px wide with PIL first.

**Step D — Fix and re-shoot until each section matches; only then ship.** Rewrite the offending
components, re-screenshot, re-compare. Iterate until every section reads as the same design as its
winner slice. A build that has not been screenshot-compared to the reference is **not shippable**,
even with a green code gate. Record the final comparison verdict in `NOTES.md`.
