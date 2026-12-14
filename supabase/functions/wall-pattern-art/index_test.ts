import { handleRequest, readBoundedBody, webpDimensions } from "./index.ts";

const origin = "https://businessjdweaver-wq.github.io";
const ticket = "12345678-1234-1234-1234-123456789012";
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const padded = data.length + (data.length & 1);
  const out = new Uint8Array(8 + padded);
  out.set(new TextEncoder().encode(type), 0);
  new DataView(out.buffer).setUint32(4, data.length, true);
  out.set(data, 8);
  return out;
}

function riff(...chunks: Uint8Array[]): Uint8Array {
  const length = 4 + chunks.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(8 + length);
  out.set(new TextEncoder().encode("RIFF"), 0);
  new DataView(out.buffer).setUint32(4, length, true);
  out.set(new TextEncoder().encode("WEBP"), 8);
  let offset = 12;
  for (const item of chunks) {
    out.set(item, offset);
    offset += item.length;
  }
  return out;
}

function vp8Payload(width: number, height: number): Uint8Array {
  return Uint8Array.from([0, 0, 0, 0x9d, 1, 0x2a, width & 255, width >> 8, height & 255, height >> 8]);
}

function extendedWebp(width: number, height: number): Uint8Array {
  const canvas = new Uint8Array(10);
  const w = width - 1, h = height - 1;
  canvas.set([w & 255, (w >> 8) & 255, (w >> 16) & 255], 4);
  canvas.set([h & 255, (h >> 8) & 255, (h >> 16) & 255], 7);
  return riff(chunk("VP8X", canvas), chunk("VP8 ", vp8Payload(width, height)));
}

function post(body: BodyInit, contentType = "image/webp"): Request {
  return new Request("https://local.test/functions/v1/wall-pattern-art", {
    method: "POST",
    headers: { origin, "content-type": contentType, "x-room-ticket": ticket },
    body,
    duplex: "half",
  } as RequestInit);
}

Deno.test("WebP parsing accepts matching VP8X frame and rejects malformed or oversized headers", () => {
  assert(webpDimensions(extendedWebp(1024, 512))?.width === 1024, "valid VP8X/VP8 image should pass");
  assert(webpDimensions(extendedWebp(2049, 1)) === null, "oversized canvas should fail");
  assert(webpDimensions(riff(chunk("VP8X", new Uint8Array(10)))) === null, "VP8X without image payload should fail");
  const canvas = new Uint8Array(10);
  const missingPadding = riff(chunk("VP8X", canvas), chunk("VP8 ", vp8Payload(1, 1)), chunk("EXIF", Uint8Array.of(1))).slice(0, -1);
  assert(webpDimensions(missingPadding) === null, "missing odd chunk padding should fail");

  const mismatched = extendedWebp(2, 1);
  mismatched[12 + 18 + 8 + 6] = 1;
  assert(webpDimensions(mismatched) === null, "frame dimensions must match VP8X canvas");
});

Deno.test("streamed body limit rejects bytes beyond 2 MiB", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(2 * 1024 * 1024));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const request = new Request("https://local.test/upload", { method: "POST", body, duplex: "half" } as RequestInit);
  assert(await readBoundedBody(request) === null, "oversized streamed request should be rejected");
});

Deno.test("handler denies non-GM without touching GitHub and deduplicates repeated bytes", async () => {
  Deno.env.set("SUPABASE_URL", "https://example.invalid");
  Deno.env.set("SUPABASE_ANON_KEY", "test-anon");
  Deno.env.set("BATTLEMAP_GITHUB_CONTENTS_TOKEN", "test-github-token");
  const originalFetch = globalThis.fetch;
  let allowed = false;
  let githubReads = 0;
  let githubWrites = 0;
  let published = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("battlemap_room_can_upload_art")) return new Response(allowed ? "true" : "false");
    if (init?.method === "PUT") {
      githubWrites++;
      published = true;
      return new Response("{}", { status: 201 });
    }
    githubReads++;
    return published ? new Response("{}", { status: 200 }) : new Response("{}", { status: 404 });
  }) as typeof fetch;

  try {
    const image = extendedWebp(64, 32);
    const denied = await handleRequest(post(image));
    assert(denied.status === 403 && githubReads === 0 && githubWrites === 0, "non-GM must not write to GitHub");

    allowed = true;
    const uploaded = await handleRequest(post(image));
    assert(uploaded.status === 200 && githubWrites === 1, "first upload should create one digest file");
    const first = await uploaded.json();
    assert(/^https:\/\/businessjdweaver-wq\.github\.io\/acqinc\/battlemap\/art\/wall-patterns\/[a-f0-9]{64}\.webp$/.test(first.url), "should return the public digest URL");

    const repeated = await handleRequest(post(image));
    const second = await repeated.json();
    assert(repeated.status === 200 && second.url === first.url && githubWrites === 1, "repeat upload should reuse existing URL");

    const malformed = await handleRequest(post(riff(chunk("VP8X", new Uint8Array(10)))));
    assert(malformed.status === 422 && githubWrites === 1, "malformed image should not publish");

    const large = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(2 * 1024 * 1024));
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    });
    const oversized = await handleRequest(post(large));
    assert(oversized.status === 413 && githubWrites === 1, "oversized image should not publish");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
