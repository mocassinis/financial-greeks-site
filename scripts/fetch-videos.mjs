// Build-time fetch of the YouTube channel RSS feed. Runs in Node (no CORS),
// writes the parsed videos to src/lib/latest-videos.json so Vite can statically
// inline them into the bundle. YouTube's feed fails now and then, so requests are
// retried. If it stays down, CI stops the deploy (the live site keeps its current
// videos), while local builds continue with an empty list and placeholder cards.

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const CHANNEL_ID = "UCEM8mimgOIJZK46kpKThl3Q"; // youtube.com/@FinancialGreeks
// The FETCH_VIDEOS_* variables exist for scripts/fetch-videos.test.mjs.
const FEED_URL =
  process.env.FETCH_VIDEOS_FEED_URL ??
  `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
const MAX_VIDEOS = 12;
const CI_ATTEMPTS = 12;
const RETRY_MS = Number(process.env.FETCH_VIDEOS_RETRY_MS ?? (process.env.CI ? 15_000 : 1_000));

const here = dirname(fileURLToPath(import.meta.url));
const outFile =
  process.env.FETCH_VIDEOS_OUT ?? resolve(here, "..", "src", "lib", "latest-videos.json");

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

function parseFeed(xml) {
  const videos = [];
  const entries = xml.split("<entry>").slice(1);
  for (const e of entries) {
    const id = e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
    const title = e.match(/<title>([^<]+)<\/title>/)?.[1];
    const published = e.match(/<published>([^<]+)<\/published>/)?.[1];
    const thumb = e.match(/<media:thumbnail url="([^"]+)"/)?.[1];
    if (!id || !title) continue;
    videos.push({
      id,
      title: decodeEntities(title),
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnail: thumb || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      publishedAt: published || "",
    });
  }
  return videos.slice(0, MAX_VIDEOS);
}

async function fetchVideos() {
  const res = await fetch(FEED_URL, {
    headers: { "user-agent": "financial-greeks-site/build-step" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const videos = parseFeed(await res.text());
  if (videos.length === 0) throw new Error("feed contained no videos");
  return videos;
}

async function main() {
  let videos = [];
  const fetchedAt = new Date().toISOString();
  // A deploy can wait for a flaky feed; local builds should not.
  const attempts = process.env.CI ? CI_ATTEMPTS : 2;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      videos = await fetchVideos();
      console.log(`[fetch-videos] parsed ${videos.length} videos from RSS feed`);
      break;
    } catch (err) {
      console.warn(`[fetch-videos] attempt ${attempt}/${attempts} failed: ${err.message}`);
      if (attempt < attempts) await sleep(RETRY_MS);
    }
  }

  if (videos.length === 0) {
    if (process.env.CI) {
      throw new Error("no videos fetched — stopping so the live site keeps its current ones");
    }
    console.warn("[fetch-videos] writing empty list — the homepage will show placeholder cards");
  }

  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify({ fetchedAt, videos }, null, 2) + "\n");
  console.log(`[fetch-videos] wrote ${outFile}`);
}

main().catch((err) => {
  console.error("[fetch-videos] fatal:", err);
  process.exit(1);
});
