// Postbuild: give every route its own HTML file so GitHub Pages answers
// /corporate, /privacy, … with 200 (from corporate.html, privacy.html, …)
// instead of serving the SPA through 404.html with a 404 status.
//
// Each copy of the shell gets the route's own <title>, og:/twitter:title,
// canonical and og:url, so crawlers don't see the subpages as duplicates of
// the homepage. Titles are read from the `const TITLE = "…"` in each route.
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const ORIGIN = "https://www.financialgreeks.gr";
const ROUTES_DIR = "src/routes";
const DIST = "dist";

const shell = readFileSync(`${DIST}/index.html`, "utf8");
const homeTitle = shell.match(/<title>([^<]*)<\/title>/)[1];

function replaceOnce(html, from, to) {
  if (!html.includes(from)) throw new Error(`route-pages: "${from}" not found in index.html`);
  return html.replace(from, to);
}

for (const file of readdirSync(ROUTES_DIR)) {
  if (!file.endsWith(".tsx") || file === "index.tsx" || file.startsWith("__")) continue;

  const slug = file.replace(/\.tsx$/, "");
  const title = readFileSync(`${ROUTES_DIR}/${file}`, "utf8").match(
    /const TITLE = "([^"]+)";/,
  )?.[1];
  if (!title) throw new Error(`route-pages: no TITLE constant in ${ROUTES_DIR}/${file}`);

  let html = shell;
  html = replaceOnce(html, `<title>${homeTitle}</title>`, `<title>${title}</title>`);
  html = replaceOnce(
    html,
    `<meta property="og:title" content="${homeTitle}" />`,
    `<meta property="og:title" content="${title}" />`,
  );
  html = replaceOnce(
    html,
    `<meta name="twitter:title" content="${homeTitle}" />`,
    `<meta name="twitter:title" content="${title}" />`,
  );
  html = replaceOnce(
    html,
    `<meta property="og:url" content="${ORIGIN}/" />`,
    `<meta property="og:url" content="${ORIGIN}/${slug}" />`,
  );
  html = replaceOnce(
    html,
    `<link rel="canonical" href="${ORIGIN}/" />`,
    `<link rel="canonical" href="${ORIGIN}/${slug}" />`,
  );

  writeFileSync(`${DIST}/${slug}.html`, html);
  console.log(`route-pages: ${DIST}/${slug}.html`);
}

// Unknown paths still get the SPA, which renders its own 404 page.
copyFileSync(`${DIST}/index.html`, `${DIST}/404.html`);
