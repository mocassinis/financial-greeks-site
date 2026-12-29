// Runs fetch-videos.mjs against a local fake feed. A deploy must never replace
// the real videos with an empty list just because YouTube's feed had a hiccup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const SCRIPT = fileURLToPath(new URL("./fetch-videos.mjs", import.meta.url));
const FEED = `<feed><entry><yt:videoId>abc123</yt:videoId><title>Τίτλος</title></entry></feed>`;
const down = { status: 503, body: "" };
const ok = { status: 200, body: FEED };

// Serves `replies` in order, repeating the last one.
async function run(replies, { ci }) {
  let requests = 0;
  const server = createServer((_req, res) => {
    const reply = replies[Math.min(requests++, replies.length - 1)];
    res.writeHead(reply.status).end(reply.body);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const dir = mkdtempSync(join(tmpdir(), "fetch-videos-"));
  const out = join(dir, "videos.json");
  try {
    const code = await new Promise((done) => {
      const child = spawn(process.execPath, [SCRIPT], {
        env: {
          ...process.env,
          CI: ci ? "true" : "",
          FETCH_VIDEOS_FEED_URL: `http://127.0.0.1:${server.address().port}/`,
          FETCH_VIDEOS_OUT: out,
          FETCH_VIDEOS_RETRY_MS: "1",
        },
      });
      child.on("close", done);
    });
    const videos = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).videos : null;
    return { code, videos, requests };
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("retries when the feed fails at first", async () => {
  const { code, videos } = await run([down, down, ok], { ci: true });
  assert.equal(code, 0);
  assert.equal(videos.length, 1);
});

test("in CI, stops the build when the feed stays down", async () => {
  const { code, videos, requests } = await run([down], { ci: true });
  assert.notEqual(code, 0);
  assert.equal(videos, null);
  assert.ok(requests > 1, "should have retried");
});

test("in CI, stops the build when the feed has no videos", async () => {
  const { code } = await run([{ status: 200, body: "<feed></feed>" }], { ci: true });
  assert.notEqual(code, 0);
});

test("locally, still builds with an empty list when the feed is down", async () => {
  const { code, videos } = await run([down], { ci: false });
  assert.equal(code, 0);
  assert.deepEqual(videos, []);
});
