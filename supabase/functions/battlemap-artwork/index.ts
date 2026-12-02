const maxBytes = 8 * 1024 * 1024;
const origin = "https://businessjdweaver-wq.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-room-ticket, x-scene-id, x-asset-ref",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Expose-Headers": "Content-Type",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const mime = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const reply = (status: number, message: string) =>
  new Response(JSON.stringify({ message }), { status, headers: { ...cors, "Content-Type": "application/json" } });

function validFormat(type: string, b: Uint8Array): boolean {
  const ascii = (start: number, end: number) => new TextDecoder().decode(b.subarray(start,end));
  if (type === "image/png") return b.length >= 33 && [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v) && ascii(12,16)==="IHDR";
  if (type === "image/jpeg") return b.length >= 4 && b[0]===255 && b[1]===216 && b[2]===255 && b[b.length-2]===255 && b[b.length-1]===217;
  if (type === "image/gif") return b.length >= 14 && ["GIF87a","GIF89a"].includes(ascii(0,6)) && b[b.length-1]===59;
  if (type === "image/webp") return b.length >= 20 && ascii(0,4)==="RIFF" && ascii(8,12)==="WEBP" && new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)+8===b.length;
  return false;
}

async function boundedBody(request: Request, limit = maxBytes): Promise<Uint8Array | null> {
  if (!request.body || Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(next.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

Deno.serve(async (request: Request) => {
  if (request.headers.get("origin") !== origin) return reply(403, "Open Battlemap Studio on its published origin.");
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (!["GET", "PUT"].includes(request.method)) return reply(405, "Use GET or PUT.");
  try {
    const ticket = request.headers.get("x-room-ticket");
    const scene = request.headers.get("x-scene-id");
    const ref = request.headers.get("x-asset-ref");
    if (!ticket || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket) ||
        !scene || scene.length > 120 || !ref || !/^[a-f0-9]{64}$/.test(ref)) {
      return reply(400, "Invalid artwork request.");
    }
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply(503, "Artwork storage is unavailable.");
    const serverHeaders = { apikey: key, Authorization: "Bearer " + key };
    const authorize = async (operation: string) => {
      const response = await fetch(url + "/rest/v1/rpc/" + "battlemap_artwork_access", {
        method: "POST", headers: { ...serverHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, requested_scene: scene, asset_ref: ref, operation }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error("Artwork authorization unavailable");
      return await response.json() === true;
    };
    const download = request.method === "GET";
    if (!await authorize(download ? "download" : "upload")) {
      return reply(403, "This room ticket cannot access the artwork.");
    }
    const object = url + "/storage/v1/object/";
    const path = "battlemap-artwork/" + ref;
    if (download) {
      const stored = await fetch(object + "authenticated/" + path, {
        headers: serverHeaders, signal: AbortSignal.timeout(20000),
      });
      if (stored.status === 404 || stored.status === 400) return reply(404, "The shared artwork is missing.");
      const type = stored.headers.get("Content-Type")?.split(";")[0];
      if (!stored.ok || !type || !mime.has(type)) return reply(502, "Artwork storage is unavailable.");
      return new Response(stored.body, { headers: { ...cors, "Content-Type": type } });
    }
    const type = request.headers.get("Content-Type") || "";
    if (!mime.has(type)) return reply(415, "Unsupported artwork format.");
    const bytes = await boundedBody(request);
    if (!bytes) return reply(413, "Choose an image no larger than 8 MiB.");
    if (!validFormat(type, bytes)) return reply(422, "The artwork file does not match its format.");
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    if (hash !== ref) return reply(422, "The artwork checksum does not match.");
    const stored = await fetch(object + path, {
      method: "POST", headers: { ...serverHeaders, "Content-Type": type, "x-upsert": "false" },
      body: bytes, signal: AbortSignal.timeout(20000),
    });
    if (!stored.ok) {
      const error = await stored.json().catch(() => ({}));
      if (stored.status !== 409 && error?.statusCode !== "409" && error?.error !== "Duplicate") {
        return reply(502, "The artwork could not be stored.");
      }
    }
    return new Response(null, { status: 204, headers: cors });
  } catch {
    return reply(503, "Artwork storage is temporarily unavailable.");
  }
});
