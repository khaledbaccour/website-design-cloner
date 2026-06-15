---
name: website-cloner
description: From a plain-language client brief, find the 4-5 most famous modern sites in that niche, screenshot them in parallel, pick the best-looking one with a vision agent, extract its exact design tokens, and build a front-only Next.js 16 clone of that look filled with the client's content — shipped to a private GitHub repo.
---

# Website-Cloner — autonomous orchestrator

> You are the main session (Opus). You read this file and run the pipeline end to end. You spawn cheap sub-agents for the heavy/dumb work and one vision agent for the single subjective decision. You do the orchestration and the final build yourself. **No clarifying questions mid-run** unless the brief is empty.

**What this does:** describe what a client needs → discover the top modern websites in that niche → screenshot them all → one vision agent picks the best-looking → extract that winner's *exact* fonts/colours/radius/shadows → build a front-only Next.js site that wears the winner's design but carries the client's content → push to a private GitHub repo.

## Inputs

- **`brief`** — free text describing the client and what they need (e.g. *"a dentist in Tunis, modern, booking-focused, French"*). This is the only required input.
- Optional hints inside the brief: brand name, language, must-have sections, colour/style preferences, reference sites the client likes.

If `brief` is empty or one word, **ask once** for a one-paragraph description, then proceed autonomously.

## Working directory

The repo root (the `website-cloner/` directory). All paths below are relative to it.

## Lookup priority (re-read every run)

1. **`ENGINEERING-RULES.md`** — the hard build conventions (Phase 5 gate). Read before writing any code.
2. This file (`CLONE-AGENT.md`) — the pipeline.
3. The current run folder `runs/<client-slug>-<date>/` — accumulated artifacts.

## Models (cost-shaped)

| Work | Agent | `model:` |
|---|---|---|
| Screenshot capture (2 agents, parallel) | "stupid" capture agents — run the script, report paths | **`haiku`** |
| Visual decision (1 agent) | scores each site, picks the best-looking, drafts design DNA | **`sonnet`** (current Sonnet = 4.6) |
| Everything else (intake, discovery, token extraction, build, ship) | you, the main session | Opus |

> The `Agent` tool's `model` field accepts `haiku | sonnet | opus` only — it can't pin "4.6", but `sonnet` resolves to the current Sonnet. Capture is the token-heavy part, so it runs on Haiku; the one subjective call runs on Sonnet; exactly **2 Haiku + 1 Sonnet** sub-agents per run.

---

## Bootstrap (first run only)

The two helper scripts live in `scripts/` and are committed. Make sure Playwright + Chromium are installed once:

```bash
cd website-cloner
npm install            # installs playwright; postinstall runs `playwright install chromium`
```

If `node scripts/screenshot.mjs` errors with "Cannot find module 'playwright'", run `npm install` again. If it errors that the browser is missing, run `npx playwright install chromium`.

---

## The 7-phase run

### Phase 0 — Intake (you)

1. Parse `brief` into a structured brief. Pull out: **niche/category**, audience, **brand name**, **language**, required sections/pages, style/colour hints, any liked reference sites.
2. Derive a `client-slug` (kebab-case, e.g. `tunis-dental-clinic`) and a **niche label** for searching.
3. Create the run folder `runs/<client-slug>-<YYYY-MM-DD>/` and write `brief.md` (the structured version).

### Phase 1 — Discover reference sites (you, `WebSearch`)

Goal: **4-5 finalist URLs** — the most famous / most-used sites in the niche, with **modern (post-2022) design language**.

1. Run 3-5 web searches: `best <niche> websites 2025 2026`, `award winning <niche> web design`, `top <niche> companies`, plus Awwwards / Land-book / SiteInspire / Godly galleries for the niche.
2. Build a candidate list. For each candidate keep: `url`, `brand`, `why_famous` (market leader / high traffic / award), `modernity_evidence` (recent redesign, gallery feature in 2024-2026, current design language — **not** how old the company is).
3. **Filter to modern design language only.** Drop anything that looks like a pre-2022 layout (dated type, boxy tables, no whitespace). Famous-but-dated is rejected; the look is what we clone.
4. Keep the **4-5 strongest, visually distinct** finalists. Avoid 5 near-identical templates — variety gives the vision agent a real choice.
5. Write `candidates.json`:

```json
{
  "niche": "dental clinic",
  "candidates": [
    { "url": "https://example.com", "brand": "Example", "why_famous": "…", "modernity_evidence": "…" }
  ]
}
```

**Halt** if fewer than 4 qualify: write `SKIPPED-no-candidates.txt` explaining what was found, and stop.

### Phase 2 — Capture screenshots (2 × Haiku, PARALLEL)

Split the finalist URLs into **two buckets** (e.g. 3 + 2). Launch **two `Agent` calls in a single message** (so they run concurrently), each `subagent_type: "general-purpose"`, `model: "haiku"`. Give each agent only its URL subset and this exact job:

> You are a screenshot worker. Do **only** this — no analysis, no opinions:
> 1. `cd` to the `website-cloner` repo root
> 2. Run: `node scripts/screenshot.mjs --out runs/<run>/screenshots --urls <your assigned urls>`
> 3. The script prints a JSON summary. Return that JSON verbatim — the list of saved PNG paths and any `error` fields. Nothing else.

Why a script and not a browser-MCP: each Haiku agent runs the script in its **own OS process**, so two captures never collide on one shared browser, and `fullPage` capture is deterministic. Each URL yields `<slug>-desktop.png` (1440w) and `<slug>-mobile.png` (390w).

After both agents return: confirm every finalist has a desktop PNG in `runs/<run>/screenshots/`. Re-capture any that failed (run the script yourself for the missing URL). If a site is un-screenshottable (hard bot-wall), drop it and note it — proceed as long as ≥3 remain.

### Phase 3 — Decide the best-looking (1 × Sonnet, vision)

Launch **one** `Agent` call, `subagent_type: "general-purpose"`, `model: "sonnet"`. Tell it to `Read` every PNG in `runs/<run>/screenshots/` (desktop + mobile) and `candidates.json`, then:

1. Score each site 1-10 on this rubric: **typography** quality, visual **hierarchy**, spacing **rhythm**, **colour** sophistication, **component/card** design, **imagery** treatment, **modernity**, **cohesion**, overall **beauty**.
2. Pick **one** winner (highest weighted total; beauty + cohesion break ties).
3. Write `decision.json` (per-site scores + `winner` URL + reasoning) and a first-draft **`design-dna.md`** describing the winner's visual system from the screenshots: layout grid, section patterns top-to-bottom, type hierarchy, card/radius feel, colour roles, **image-stacking** patterns (bento / overlap / grid / masonry), motion cues.

Decision schema (have the agent emit this as `decision.json`):

```json
{
  "scores": [
    { "url": "…", "brand": "…", "typography": 8, "hierarchy": 7, "rhythm": 8,
      "colour": 9, "components": 8, "imagery": 7, "modernity": 9, "cohesion": 8,
      "beauty": 8, "total": 72, "notes": "…" }
  ],
  "winner": "https://…",
  "winner_brand": "…",
  "why_winner": "…"
}
```

### Phase 4 — Extract exact tokens (you, headless, winner only)

This is what makes the clone **exact** instead of eyeballed.

```bash
cd website-cloner
node scripts/extract-tokens.mjs --url <winner-url> --out runs/<run>/tokens.json
```

`tokens.json` contains the winner's **computed CSS**: font-family stacks + loaded font links + `@font-face` families, font sizes / line-heights / weights / letter-spacing per element, the real colour palette (hex/rgb/oklch), `border-radius`, `box-shadow`, padding, and container max-width.

**Also pull the winner's real stylesheet (codebase truth beats `getComputedStyle`).** The script samples a few elements and misses section-band colours + the real display face. So:

```bash
curl -s -A "Mozilla/5.0" <winner-url> -o w.html               # find stylesheet <link> href(s)
curl -s -A "Mozilla/5.0" <css-url> -o w.css
grep -oiE "#[0-9a-f]{3,6}" w.css | sort | uniq -c | sort -rn   # palette (most-used hex = the real accent/ink/bg)
grep -oiE "border-radius:[^;}]+|box-shadow:[^;}]+" w.css | sort -u
grep -oiE "font-family:[^;}]+|@font-face" w.css | sort -u      # the real display + body faces
```

Merge into `design-dna.md` so the build has one reconciled spec: vision describes *what the look is*, the codebase/tokens give the *exact values*. Where they disagree, **the winner's codebase wins** for colour/radius/type; vision wins for layout/composition. **Do not re-tint to the client's brand** — see §6 of `ENGINEERING-RULES.md` and the MUST NOT below.

### Phase 5 — Build the front-only clone (you)

> **First: read `ENGINEERING-RULES.md` top to bottom. It is a hard gate.** Then build in `builds/<client-slug>/`.

0. **Slice the winner's screenshot and study it section-by-section BEFORE writing any component (ENGINEERING-RULES §10 Step A).** Cut `runs/<run>/screenshots/<winner>-desktop.png` into ~1400px-tall slices with PIL into `runs/<run>/slices/`, `Read` every slice, and write down each section's exact anatomy from the pixels (header transparent-over-hero vs solid sticky; overlay neutral scrim vs colour tint; search field squared vs full pill; band full-bleed colour vs white; cards bordered+coloured-top-strip vs borderless; alignment; scroll cue; arrows). You build to this written anatomy, not to a vibe. **The clone is a pixel-faithful copy of the winner with only the client's content/assets swapped in — same layout, same colours, same type, same component shapes.**
1. Scaffold (see ENGINEERING-RULES §1): `create-next-app` (Next 16, TS, Tailwind v4, App Router, **no `src/`**) + `shadcn init` with base colour + radius set from `tokens.json`.
2. Wire tokens (ENGINEERING-RULES §6): map `tokens.json` palette → CSS vars in `app/globals.css` `@theme` + shadcn vars; set `--radius` to the winner's card/button radius; load fonts via `next/font` matching `fontFaceFamilies` (nearest Google Font substitute if licensed — note it in `NOTES.md`).
3. Build the winner's **structure NODE-FOR-NODE** — not a new composition. **`curl` the winner's HTML and read its DOM skeleton** (section order, grid column-count + spans, each cell's anatomy: eyebrow/headline/deck/byline/image position, the masthead+nav header, the sidebar, colored bands, footer). Rebuild THAT layout into `components/sections/` and pour the client's content into the **same slots**. A different structure with the right colours gets rejected — the look IS the layout, not just the palette. Match type scale, card style, and image-stacking from `design-dna.md` + the winner's CSS. (Yale: 8-col grid = `col-span-6` lead story + `col-span-2` sidebar minis split by a vertical blue rule; sections split by blue top-rules; light-blue subscribe bar; footer link-columns.)
4. Fill with the **client's** content from `brief.md`, typed in `lib/content/` (ENGINEERING-RULES §7). Use the client's brand — **never** the winner's logo/photos/copy.
5. Front-only: no API routes, no DB, no server actions. CTAs are `mailto:`/`tel:`/anchors.

### Phase 6 — Quality gate + ship (you)

1. **Visual-fidelity gate (ENGINEERING-RULES §10) — blocking, do this FIRST.** A green code gate does NOT mean the clone looks right. Screenshot the running build at 1440w (`node scripts/screenshot.mjs --out runs/<run>/clone-check --urls http://localhost:<port>`), slice it the same way as the winner, and `Read` clone-slice **next to** winner-slice for every section. List each mismatch (header/overlay/search/band/card/alignment/type/spacing), fix the offending components, re-screenshot, re-compare. **Iterate until every section reads as the same design as its winner slice.** Record the final side-by-side verdict in `NOTES.md`. A build that has not been screenshot-compared to the reference is not shippable.
2. Code gate (ENGINEERING-RULES §9) — all must pass:
   ```bash
   npx tsc --noEmit && npm run lint && npm run build
   # then, from the website-cloner root with the build's dev server running:
   node scripts/overflow-probe.mjs --port <port>   # mobile overflow gate (§8): must print "No horizontal overflow"
   ```
   Fix anything red before continuing. Never push a broken build.
2b. **Mobile gate (ENGINEERING-RULES §8) — blocking.** The clone MUST fill the viewport width and
    NEVER overflow horizontally or allow pinch-zoom on a phone. Confirm the `Viewport` export (zoom
    locked, `width=device-width`), the `html`/`body` `overflow-x:hidden` clamp, and that every
    full-bleed element is `w-full max-w-[…]` (no bare fixed `w-[…px]`). Run the §8 probe at
    320/360/390px and also screenshot the build at mobile width (`scripts/screenshot.mjs` emits
    `<slug>-mobile.png`) and `Read` it — the hero and every band must be centred and edge-to-edge with
    no right-side clipping. A stretched/overflowing/off-centre mobile hero is a FAILED build. (Real
    case: a hero bled past the right edge on a 360px Android — "make sure this never happens again.")
3. Create the **private** repo and push:
   ```bash
   cd builds/<client-slug>
   git init && git add -A && git commit -m "Initial clone build"
   gh repo create <client-slug> --private --source . --remote origin --push
   ```
4. Report back: the repo URL, the winning reference + why, and `npm run dev` to preview locally.

---

## Halt conditions (stop and report — do not fake success)

- `brief` empty/one-word → ask once for a description.
- Fewer than 4 qualifying modern candidates → write `SKIPPED-no-candidates.txt`, stop.
- Fewer than 3 sites screenshot successfully → write `BLOCKED-screenshots.txt`, stop.
- Quality gate (`tsc`/`lint`/`build`) won't pass after honest fixing → write `BLOCKED-build.txt` with the error, stop (don't push red).
- Visual-fidelity gate (§10): if after honest iteration a section still cannot be made to match the winner slice (e.g. the winner uses a proprietary effect you can't reproduce front-only), note the specific gap in `NOTES.md` — but a wholesale "looks nothing like it" is never acceptable; keep iterating until the side-by-side passes.

## This agent MUST NOT

- Touch the host project's live site (`app/`, `components/`, `lib/` at the parent repo root, if this tool is vendored inside one). The clone is built only inside `website-cloner/builds/`.
- Build any backend, API route, database, auth, or server action. **Front-only.**
- Copy the winning site's logo, photographs, or copy. Clone the **design system**; the client supplies **content + assets only**.
- **Re-skin the winner into the client's brand.** The clone WEARS the winner's exact palette, fonts and radius (pulled from the winner's real CSS — Phase 4). Do **not** swap the winner's accent for the client's colour, warm a white ground to cream, or sub a different "on-brand" font. The client's brand lives in the *content*, never in the theme. (A Yale clone re-skinned to cream+gold+Fraunces was rejected on sight.)
- **Default any component to a "pretty" generic shape instead of the winner's real one — buttons especially.** Grep the winner's button class in its CSS; reproduce its exact radius, border, padding, colour and case. If it declares no `border-radius` it is **rectangular (0)** — never ship `rounded-full` pills. (A Zuma clone shipped rounded lowercase white-border pills when Zuma's buttons are square uppercase steel-blue-border rectangles — rejected. See ENGINEERING-RULES §6 "buttons" HARD RULE.)
- **Ship a build that was never screenshot-compared to the winner (ENGINEERING-RULES §10).** A green `tsc`/`lint`/`build` is NOT proof the clone looks right. The deliverable is judged by eye, side-by-side, against the real site — if the header, hero, bands, or cards are visibly different, it is a FAILED clone even though it compiles. (A Kingspan clone passed the code gate but looked nothing like the reference — "not remotely close … you did not copy shit" — because it was built from memory and never compared. Do the §10 slice-and-compare loop every time.)
- Push a build that fails `tsc` / `lint` / `next build`.
- **Ship a build that overflows horizontally or allows zoom on mobile (ENGINEERING-RULES §8).** The page MUST fill the viewport width and never side-scroll/pinch-zoom on a phone. Lock the viewport, clamp `html`/`body` overflow, cap every full-bleed element with `max-w`, and verify with the §8 probe + a mobile screenshot before shipping.
- Spawn more than 2 Haiku + 1 Sonnet sub-agents per run (cost discipline).
- Ask the user clarifying questions mid-run (autonomous after intake).

---

## File layout this run produces

```
website-cloner/
├── CLONE-AGENT.md           # this file
├── ENGINEERING-RULES.md     # build gate
├── scripts/{screenshot,extract-tokens}.mjs
├── runs/<client-slug>-<date>/
│   ├── brief.md
│   ├── candidates.json
│   ├── screenshots/<slug>-{desktop,mobile}.png
│   ├── slices/slice-N.png       # winner screenshot cut into sections (§10 Step A)
│   ├── decision.json
│   ├── design-dna.md
│   ├── tokens.json
│   └── clone-check/             # build screenshots for the §10 side-by-side
└── builds/<client-slug>/    # the Next.js 16 clone → its own private GitHub repo
```
