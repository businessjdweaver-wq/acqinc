const origin = "https://businessjdweaver-wq.github.io";
const pages = origin + "/acqinc/battlemap/art/wall-patterns/";
const maxBytes = 2 * 1024 * 1024;
const maxDimension = 2048;
const maxPixels = 4_194_304;
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, content-type, x-room-ticket",
  "Cache-Control": "no-store",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

export function webpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length < 25 || text(0, 4) !== "RIFF" || text(8, 12) !== "WEBP" ||
      new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) + 8 !== bytes.length) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Array<{ type: string; start: number; length: number }> = [];
  let cursor = 12;
  while (cursor < bytes.length) {
    if (cursor + 8 > bytes.length || chunks.length >= 8) return null;
    const type = text(cursor, cursor + 4);
    const length = view.getUint32(cursor + 4, true);
    const end = cursor + 8 + length;
    const paddedEnd = end + (length & 1);
    if (end > bytes.length || paddedEnd > bytes.length) return null;
    chunks.push({ type, start: cursor + 8, length });
    cursor = paddedEnd;
  }
  if (cursor !== bytes.length || !chunks.length) return null;

  const limit = (width: number, height: number) => width >= 1 && height >= 1 &&
    width <= maxDimension && height <= maxDimension && width * height <= maxPixels;
  const imageSize = (chunk: { type: string; start: number; length: number }) => {
    const at = chunk.start;
    if (chunk.type === "VP8L" && chunk.length >= 5 && bytes[at] === 0x2f && (bytes[at + 4] >> 5) === 0) {
      return {
        width: 1 + (bytes[at + 1] | ((bytes[at + 2] & 0x3f) << 8)),
        height: 1 + ((bytes[at + 2] >> 6) | (bytes[at + 3] << 2) | ((bytes[at + 4] & 0x0f) << 10)),
      };
    }
    if (chunk.type === "VP8 " && chunk.length >= 10 && (bytes[at] & 1) === 0 &&
        ((bytes[at] >> 1) & 7) <= 3 && bytes[at + 3] === 0x9d && bytes[at + 4] === 0x01 && bytes[at + 5] === 0x2a) {
      return {
        width: (bytes[at + 6] | (bytes[at + 7] << 8)) & 0x3fff,
        height: (bytes[at + 8] | (bytes[at + 9] << 8)) & 0x3fff,
      };
    }
    return null;
  };

  const extended = chunks[0].type === "VP8X";
  if (extended) {
    const ext = chunks[0];
    if (chunks.length < 2 || ext.length !== 10) return null;
    const flags = bytes[ext.start];
    if ((flags & 0xc3) !== 0) return null; // Reserved bits and animation flag.
    const width = 1 + bytes[ext.start + 4] + (bytes[ext.start + 5] << 8) + (bytes[ext.start + 6] << 16);
    const height = 1 + bytes[ext.start + 7] + (bytes[ext.start + 8] << 8) + (bytes[ext.start + 9] << 16);
    if (!limit(width, height)) return null;
    let image: { width: number; height: number } | null = null;
    let alpha = false;
    const known = new Set(["VP8X", "ICCP", "ALPH", "VP8 ", "VP8L", "EXIF", "XMP "]);
    for (let i = 1; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!known.has(chunk.type)) return null;
      if (chunk.type === "VP8X") return null;
      if (chunk.type === "ALPH") {
        if (alpha || image || chunk.length < 1) return null;
        alpha = true;
      }
      if (chunk.type === "VP8 " || chunk.type === "VP8L") {
        if (image || (alpha && chunk.type !== "VP8 ")) return null;
        image = imageSize(chunk);
        if (!image) return null;
      }
    }
    if (!image || image.width !== width || image.height !== height || (alpha && !(flags & 0x10))) return null;
    return { width, height };
  }

  if (chunks.length !== 1 || (chunks[0].type !== "VP8 " && chunks[0].type !== "VP8L")) return null;
  const dimensions = imageSize(chunks[0]);
  return dimensions && limit(dimensions.width, dimensions.height) ? dimensions : null;
}

export async function readBoundedBody(request: Request): Promise<Uint8Array | null> {
  const declared = request.headers.get("content-length");
  if (!request.body || (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes))) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(next.value);
  }
  if (!length) return null;
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const stride = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += stride) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + stride));
  }
  return btoa(binary);
}

export const handleRequest = async (request: Request) => {
  if (request.headers.get("origin") !== origin) return reply(403, { error: "Open Battlemap Studio on GitHub Pages." });
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405, { error: "Use POST." });
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "image/webp") {
    return reply(415, { error: "Upload an optimized WebP image." });
  }

  const ticket = request.headers.get("x-room-ticket");
  if (!ticket || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket)) {
    return reply(400, { error: "Invalid room ticket." });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const githubToken = Deno.env.get("BATTLEMAP_GITHUB_CONTENTS_TOKEN");
    if (!supabaseUrl || !anonKey || !githubToken) return reply(503, { error: "Pattern uploads are unavailable." });

    const auth = await fetch(supabaseUrl + "/rest/v1/rpc/battlemap_room_can_upload_art", {
      method: "POST",
      headers: { apikey: anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ ticket }),
      signal: AbortSignal.timeout(8000),
    });
    if (!auth.ok || await auth.json() !== true) return reply(403, { error: "Sign in as GM to upload wall patterns." });

    const bytes = await readBoundedBody(request);
    if (!bytes) return reply(413, { error: "Choose an image no larger than 2 MiB." });
    if (!webpDimensions(bytes)) return reply(422, { error: "Invalid WebP or unsupported image dimensions." });
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    const path = "battlemap/art/wall-patterns/" + hash + ".webp";
    const githubUrl = "https://api.github.com/repos/businessjdweaver-wq/acqinc/contents/" + path;
    const githubHeaders = {
      Authorization: "Bearer " + githubToken,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    const existing = await fetch(githubUrl, { headers: githubHeaders, signal: AbortSignal.timeout(10000) });
    if (!existing.ok) {
      if (existing.status !== 404) return reply(502, { error: "GitHub could not check the pattern." });
      const saved = await fetch(githubUrl, {
        method: "PUT",
        headers: githubHeaders,
        body: JSON.stringify({
          message: "Add Battlemap wall pattern",
          content: toBase64(bytes),
          branch: "main",
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!saved.ok) {
        // A parallel upload may have created the same digest path after our GET.
        const raced = await fetch(githubUrl, { headers: githubHeaders, signal: AbortSignal.timeout(10000) });
        if (!raced.ok) return reply(502, { error: "GitHub could not save the pattern." });
      }
    }
    return reply(200, { url: pages + hash + ".webp" });
  } catch {
    return reply(503, { error: "Could not upload the wall pattern. Try again." });
  }
};

if (import.meta.main) Deno.serve(handleRequest);
