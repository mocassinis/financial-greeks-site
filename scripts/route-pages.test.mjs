// Run after `npm run build`: checks the per-route HTML files that let GitHub
// Pages answer /corporate, /privacy, … with 200 instead of the 404 fallback.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const ORIGIN = "https://www.financialgreeks.gr";
const ROUTES = {
  corporate: "Εταιρικές Πληροφορίες — Financial Greeks",
  privacy: "Πολιτική Απορρήτου — Financial Greeks",
  terms: "Όροι Χρήσης — Financial Greeks",
  cookies: "Πολιτική Cookies — Financial Greeks",
};

for (const [slug, title] of Object.entries(ROUTES)) {
  test(`dist/${slug}.html exists so Pages serves /${slug} with 200`, () => {
    assert.ok(existsSync(`dist/${slug}.html`), `dist/${slug}.html missing`);
  });

  test(`dist/${slug}.html carries its own title, canonical and og:url`, () => {
    const html = readFileSync(`dist/${slug}.html`, "utf8");
    assert.match(html, new RegExp(`<title>${title}</title>`));
    assert.ok(html.includes(`<meta property="og:title" content="${title}" />`));
    assert.ok(html.includes(`<meta name="twitter:title" content="${title}" />`));
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}/${slug}" />`));
    assert.ok(html.includes(`<meta property="og:url" content="${ORIGIN}/${slug}" />`));
    assert.ok(!html.includes(`href="${ORIGIN}/" />`), "still canonicalises to the homepage");
  });
}

test("the homepage and 404 fallback are left untouched", () => {
  const index = readFileSync("dist/index.html", "utf8");
  assert.ok(index.includes(`<link rel="canonical" href="${ORIGIN}/" />`));
  assert.equal(readFileSync("dist/404.html", "utf8"), index);
});
