# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Marketing site for "οι Financial Greeks" (Greek finance content brand). Greek-language single-page app with a handful of legal subpages. Built as a **client-only React SPA** with Vite, deployed as plain static files (`html` / `js` / `css`) to GitHub Pages. Originally a TanStack Start SSR app on Cloudflare Workers — that infrastructure was removed; see "Migration history" at the bottom if you need context.

## Design source of truth: Lovable

**Design decisions are made in Lovable first and then ported into this repo. Do not
redesign here.** If you find yourself inventing a colour, a spacing value, or a layout
in this codebase, stop — it belongs in Lovable, or the port has drifted and the fix is to
re-port rather than to improvise.

- preview (what the site is *supposed* to look like): https://financialgreeks.lovable.app
- editor: https://lovable.dev/projects/075255f0-e483-4bc3-b5de-e925f2f5df52

The two are **not** synced. Lovable publishes to its own preview domain; this repo
publishes to `www.financialgreeks.gr`. Every Lovable change needs a manual port, and
nothing detects drift automatically — assume the two have diverged until you have checked.

### Porting a change from Lovable

Read Lovable's *deployed bundle* rather than its UI. It is server-rendered, so the built
files hand you exact values instead of eyeballed ones:

```bash
B=https://financialgreeks.lovable.app
curl -s $B/ | command grep -oE '/assets/[A-Za-z0-9._-]+\.(css|js)' | sort -u
curl -s $B/assets/styles-<hash>.css    # compiled :root palette, in hex
curl -s $B/assets/Chrome-<hash>.js     # minified header/footer JSX
```

- **Colours** — the compiled CSS holds one `:root` block with the palette as hex (plus a
  `lab()` fallback block; ignore it). Convert the hex to oklch and edit `:root` in
  `src/styles.css`. Nothing else needs to change — the site is entirely token-driven, so
  `:root` is the only place colours live. Round-trip your oklch back to hex and compare
  against Lovable's before committing; a couple of units per channel is rounding, more
  than that is a mistake.
- **Markup** — the minified `Chrome-*.js` and per-route chunks carry the exact Tailwind
  class strings. Copy them verbatim so the port stays faithful.
- **Images** — Lovable's CDN re-encodes every asset to WebP no matter what `Accept`
  header you send, and downscales it. Pull originals from the client's Drive folder
  instead (see "Branding assets" below).

**Do not port Lovable's `index.html` meta wholesale.** Some of it is wrong: `twitter:title`
is `"FGs"` and `twitter:description` is Financial *Europeans* copy in English. The meta
block in this repo is deliberately corrected and more complete (canonical, icon links,
`og:url`, image dimensions, `theme-color`) — treat this repo as the source of truth for
`<head>`, and Lovable as the source of truth for everything you can see.

## Commands

- `npm run dev` — Vite dev server.
- `npm run build` — production build → `dist/` (static files ready to upload).
- `npm run preview` — preview the production build locally.
- `npm run lint` — ESLint (TypeScript + react-hooks + prettier).
- `npm run format` — Prettier write across the repo.

`npm test` runs the `node:test` checks in `scripts/*.test.mjs` (build first: some of them read `dist/`). There is no separate typecheck script (TS errors surface during `vite build`).

## Deployment

Pushing to `main` deploys: `.github/workflows/deploy.yml` runs `npm run build` + `npm test` and publishes `dist/` to **GitHub Pages** at `www.financialgreeks.gr` (custom domain set in the repo's Pages settings). GitHub Pages ignores `.htaccess`, so routing works through files:

- `index.html` — SPA shell for `/`.
- `corporate.html`, `privacy.html`, `terms.html`, `cookies.html` — written by the `postbuild` step (`scripts/route-pages.mjs`), one per non-index route in `src/routes/`. Pages serves `/corporate` from `corporate.html` with **200**, and each copy carries the route's own `<title>`, `og:title`, `twitter:title`, canonical and `og:url` (title read from the route's `const TITLE = "…"`). A new route needs nothing extra beyond that constant — the script throws if it is missing.
- `404.html` — copy of the shell for unknown paths; the SPA renders its own not-found UI there.

`npm test` (`node --test scripts/`) checks those files after a build.

## Architecture

**Stack:** Vite + React 19 + TanStack Router (file-based, client-only) + TanStack Query, Tailwind v4, shadcn/ui (new-york style, slate base). No SSR, no server functions, no runtime backend — everything ships as static assets.

**Path alias:** `@/*` → `src/*` (via `tsconfig.json` + `vite-tsconfig-paths`).

### Entry points

- `index.html` (project root) — Vite's SPA shell. Holds the static `<title>`, OG/Twitter meta, Google Fonts (Sora + Inter, Greek subsets), and `<div id="root"></div>`. Initial document title comes from here; per-route titles are set client-side.
- `src/main.tsx` — client bootstrap. Creates the `QueryClient` and the TanStack Router, wraps `<RouterProvider />` in `<QueryClientProvider />`, mounts into `#root`. Declares the router type via `declare module "@tanstack/react-router"` for end-to-end type safety.

### Routing

File-based via TanStack Router in `src/routes/`. `routeTree.gen.ts` is auto-generated by `@tanstack/router-plugin/vite` (configured in `vite.config.ts` with `autoCodeSplitting: true`) — **never edit by hand**. Routes: `/` (`index.tsx`), `/corporate`, `/privacy`, `/terms`, `/cookies`. `__root.tsx` renders `<Outlet />` + `<CookieBanner />` plus the shared 404 / error UIs.

### Per-page meta in SPA mode

There's no SSR head manager. Each route component sets its own `document.title` via a small `useEffect(() => { document.title = TITLE; }, [])`. If a route needs to change description/OG tags too, add a similar effect that mutates the relevant `<meta>` element — don't try to reintroduce the TanStack Router `head()` / `<HeadContent />` API, it relies on infrastructure that was removed.

**SEO caveat:** rendering is client-only, so crawlers that don't execute JS see only the static `<head>` of the HTML file they were served. The per-route files from `scripts/route-pages.mjs` give each route its own title/canonical/og:url, but the description and body still come from the homepage shell — full prerendering is the next step if per-page descriptions or content-in-HTML ever matter.

### UI components

shadcn/ui in `src/components/ui/` (configured via `components.json`: `style: "new-york"`, `baseColor: "slate"`, icon library `lucide`). Site-specific components in `src/components/site/`: `Chrome.tsx` (header + footer), `CookieBanner.tsx`, `LegalLayout.tsx`, `VideoThumb.tsx`.

### Styling

Tailwind v4 with CSS-first config in `src/styles.css` (`@import "tailwindcss"`, `@theme inline { ... }`). Custom design tokens: `--coral`, `--mint`, `--ink`, `--surface`, plus gradient utilities (`bg-grad-coral`, etc.) and `shadow-glow`. Dark creator palette in oklch. Greek + Latin font subsets are loaded from Google Fonts in `index.html`.

**Brand colour is blue.** The palette was rebranded from the original coral/red to the FG blue (`--primary` / `--coral` = `oklch(0.55 0.20 260)` ≈ `#1c69e3`). The token *names* `--coral` / `--mint` / `bg-grad-coral` were deliberately kept so the rest of the source didn't have to churn — **`--coral` holds blue, not coral.** Don't "fix" a component by swapping `bg-grad-coral` for something else; change the token in `:root` if the brand colour moves again. Everything on the site is token-driven, so `:root` is the only place colours live.

### Branding assets

- `src/assets/fg-logo.png` — the FG lockup (blue mark + white wordmark, transparent). Imported by `Chrome.tsx` and rendered in both the header (`h-10 md:h-12`) and the footer (`h-12`). The other `src/assets/fe-*.png` / `*.jpg` files are unused leftovers from the Financial Europeans template — nothing imports them, so Vite never bundles them.
- `public/favicon.ico` (multi-size 16→256), `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png` — all derived from the brand avatar (FG mark on white with a diagonal accent).
- `public/og-image.png` — 1200×630 social card (logo on the brand dark background). Referenced from `index.html` by **absolute** URL (`https://www.financialgreeks.gr/og-image.png`) because social crawlers won't resolve relative ones.

Masters for all of these live in the client's "Financial Greeks Γραφιστικά" Google Drive
folder (owner `mariana@financialeuropeans.com`); the site copies are downscaled
derivatives, so regenerate from the masters rather than upscaling what's in the repo.
The Drive connector does not index that folder — a `parentId` search comes back empty —
so read the file IDs off the folder page in a browser and fetch each one with
`https://drive.usercontent.google.com/download?id=<ID>&export=download`.

### Cookie consent

`CookieBanner` persists the choice to `localStorage` under the key `fg-cookie-consent` (`accepted` | `rejected`). No analytics scripts are loaded — the banner is informational and a placeholder for future tracking.

### YouTube content (build-time RSS)

The homepage shows the channel's actual latest videos by fetching the RSS feed **at build time**, not at request time. The pipeline:

1. `scripts/fetch-videos.mjs` (Node script) hits `https://www.youtube.com/feeds/videos.xml?channel_id=UCEM8mimgOIJZK46kpKThl3Q`, parses up to 12 entries with regex, writes `src/lib/latest-videos.json`. CORS doesn't apply because this runs in Node, not the browser.
2. `package.json` wires it as a `prebuild` and `predev` hook, so `npm run dev` and `npm run build` both regenerate the snapshot first.
3. `src/routes/index.tsx` does `import latestVideos from "@/lib/latest-videos.json"` — Vite inlines the JSON into the bundle. Real `<img>` thumbnails (`i.ytimg.com/vi/<id>/hqdefault.jpg`) render in `VideoThumb`. The script retries failed requests. If the feed stays down, **CI fails the build on purpose** so the live site keeps its current videos; a local build instead writes a valid empty file and the homepage falls back to the `gradientHero` / `gradientRecent` placeholder cards.
4. `.github/workflows/deploy.yml` has a daily cron (`"0 6 * * *"`, 06:00 UTC) on top of the push trigger, so new videos appear within 24h without anyone pushing code.

`src/lib/latest-videos.json` is **gitignored** — never commit it. If you need to refresh thumbnails locally, just `npm run build` (or run the script directly: `node scripts/fetch-videos.mjs`).

## Conventions

- Greek copy throughout user-facing UI. Keep that language unless the user explicitly asks for translation.
- Brand-owned external links live as module-level constants at the top of components (e.g. `YT`, `IG`, `LI`, `MAIL` in `Chrome.tsx`). Keep them centralized — they recur across pages.
- Recharts, react-hook-form, zod, and many Radix primitives are already installed but the current site does not use most of them. Don't assume they're wired up.

## Migration history (for context only)

This project started life from the Lovable `tanstack_start_ts_2026-05-06` template — TanStack Start (SSR) on Cloudflare Workers, with a `getLatestVideos` server function pulling the YouTube RSS feed. It was converted to a client-only SPA so it could be deployed on plain Apache shared hosting via FTP. The following were removed in that migration: `src/server.ts`, `src/start.ts`, `src/lib/error-capture.ts`, `src/lib/error-page.ts`, `src/lib/youtube.functions.ts`, `src/router.tsx`, `wrangler.jsonc`, and the `@tanstack/react-start`, `@cloudflare/vite-plugin`, `@lovable.dev/vite-tanstack-config` dependencies. Don't reintroduce them without re-planning the deploy target.
