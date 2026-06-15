# website-cloner

An autonomous orchestrator that builds a client a website which **wears the design system of the best-looking site in their niche**, while carrying the **client's own content**.

Given a one-line brief (*"a dentist in Tunis, modern, booking-focused, French"*), it discovers the top modern sites in that niche, screenshots them, picks the best-looking one, extracts that winner's **exact** fonts / colours / radius / shadows, and builds a front-only Next.js site that reproduces the winner's look pixel-faithfully — then ships it to its own repo.

It is designed to be driven by an LLM agent (the pipeline lives in `CLAUDE.md`), using a couple of small Playwright helper scripts for the deterministic, token-heavy work.

## How it works — the 7-phase pipeline

| Phase | What happens |
|---|---|
| 0 · Intake | Parse the brief into niche / brand / language / required sections. |
| 1 · Discover | Web-search the most famous **modern** (post-2022) sites in the niche → 4–5 finalist URLs. |
| 2 · Capture | Screenshot every finalist (desktop 1440w + mobile 390w) via `scripts/screenshot.mjs`. |
| 3 · Decide | A vision pass scores each site and picks the single best-looking winner. |
| 4 · Extract | Pull the winner's **exact** computed CSS + real stylesheet → `tokens.json`. |
| 5 · Build | Reproduce the winner's layout node-for-node in Next.js, pouring in the client's content. |
| 6 · Gate + ship | Code gate (`tsc`/`lint`/`build`) + a visual side-by-side fidelity gate, then push. |

The full, authoritative spec is in **[`CLAUDE.md`](CLAUDE.md)** (the pipeline) and **[`ENGINEERING-RULES.md`](ENGINEERING-RULES.md)** (the hard build conventions — the Phase 5 gate).

## Setup

```bash
cd website-cloner
npm install            # installs Playwright; postinstall runs `playwright install chromium`
```

If a script errors that the browser is missing, run `npx playwright install chromium`.

## Scripts

| Script | Purpose |
|---|---|
| `scripts/screenshot.mjs` | Capture desktop (1440w) + mobile (390w) full-page PNGs of given URLs. `npm run screenshot -- --out <dir> --urls <url…>` |
| `scripts/extract-tokens.mjs` | Extract a site's computed CSS — font stacks, sizes, colours, radius, shadows → `tokens.json`. `npm run tokens -- --url <url> --out <file>` |
| `scripts/analyze.mjs` | Deeper per-role type/colour analysis of the chosen winner (title/body/label fonts, exact text colours). |
| `scripts/contact-sheet.mjs` | Stitch captured screenshots into a single contact sheet for review. |
| `scripts/overflow-probe.mjs` | Mobile gate — probe a running build for horizontal overflow at narrow widths. |

## Repo layout & what's not committed

```
website-cloner/
├── CLAUDE.md              # the pipeline
├── ENGINEERING-RULES.md   # the build gate
├── scripts/*.mjs          # Playwright helpers
├── package.json
├── runs/                  # per-client run artifacts  → gitignored
└── builds/                # per-client Next.js clones  → gitignored
```

`runs/` and `builds/` hold per-client artifacts and generated output (briefs, screenshots, design tokens, and the actual built sites). They are **gitignored** — client work and generated builds do not belong in this tool's repo; each client build gets its own repo.
