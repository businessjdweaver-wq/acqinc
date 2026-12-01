const maxBytes = 24 * 1024 * 1024;
const origin = "https://businessjdweaver-wq.github.io";
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-room-ticket, x-scene-id, x-standee-id, x-asset-ref, x-asset-kind",
  "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
  "Access-Control-Expose-Headers": "Content-Type",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const mime = new Set(["model/gltf-binary", "model/stl", "application/zip", "application/vnd.unity"]);
const reply = (status: number, message: string) =>
  new Response(JSON.stringify({ message }), { status, headers: { ...cors, "Content-Type": "application/json" } });

function validFormat(type: string, bytes: Uint8Array): boolean {
  const prefix = new TextDecoder().decode(bytes.subarray(0, 256));
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  switch (type) {
    case "model/gltf-binary":
      return bytes.length >= 20 && prefix.startsWith("glTF") &&
        data.getUint32(4, true) === 2 && data.getUint32(8, true) === bytes.length;
    case "application/zip":
      return bytes.length >= 22 && bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
    case "application/vnd.unity":
      return prefix.startsWith("UnityFS\0");
    case "model/stl":
      return (bytes.length >= 84 && bytes.length === 84 + data.getUint32(80, true) * 50) ||
        /^\s*solid[^\r\n]*[\r\n]+\s*facet\s+normal\b/i.test(prefix);
    default:
      return false;
  }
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
    const standee = request.headers.get("x-standee-id");
    const ref = request.headers.get("x-asset-ref");
    if (!ticket || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket) ||
        !scene || scene.length > 120 || (standee && standee.length > 120) || !ref || !/^[a-f0-9]{64}$/.test(ref)) {
      return reply(400, "Invalid miniature request.");
    }
    const kind = request.headers.get("x-asset-kind") || "model";
    if (kind !== "model" && kind !== "paint") return reply(400, "Invalid asset kind.");
    const paint = kind === "paint";
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return reply(503, "Miniature storage is unavailable.");
    const serverHeaders = { apikey: key, Authorization: "Bearer " + key };
    const authorize = async (operation: string) => {
      const response = await fetch(url + "/rest/v1/rpc/" + (paint ? "battlemap_paint_storage" : "battlemap_miniature_storage"), {
        method: "POST", headers: { ...serverHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, requested_scene: scene, object_id: standee, [paint ? "paint_ref" : "asset_ref"]: ref, operation }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error("Miniature authorization unavailable");
      return await response.json() === true;
    };
    const download = request.method === "GET";
    if (!await authorize(download ? "download" : "upload")) {
      return reply(403, "This room ticket cannot access the miniature.");
    }
    const object = url + "/storage/v1/object/";
    const path = (paint ? "battlemap-miniature-paint/" : "battlemap-miniatures/") + ref;
    if (download) {
      const stored = await fetch(object + "authenticated/" + path, {
        headers: serverHeaders, signal: AbortSignal.timeout(20000),
      });
      if (stored.status === 404 || stored.status === 400) return reply(404, "The shared miniature is missing.");
      const type = stored.headers.get("Content-Type")?.split(";")[0];
      if (!stored.ok || !type || !(paint ? type === "application/octet-stream" : mime.has(type))) return reply(502, "Miniature storage is unavailable.");
      return new Response(stored.body, { headers: { ...cors, "Content-Type": type } });
    }
    const type = request.headers.get("Content-Type") || "";
    if (!(paint ? type === "application/octet-stream" : mime.has(type))) return reply(415, "Unsupported miniature format.");
    const bytes = await boundedBody(request, paint ? 8388608 : maxBytes);
    if (!bytes) return reply(413, paint ? "Paint exceeds 8 MiB." : "Choose a model no larger than 24 MiB.");
    if (paint ? bytes.length < 5 || new TextDecoder().decode(bytes.subarray(0,4)) !== "BMP1" : !validFormat(type, bytes)) return reply(422, "The miniature file does not match its format.");
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
    if (hash !== ref) return reply(422, "The miniature checksum does not match.");
    const stored = await fetch(object + path, {
      method: "POST", headers: { ...serverHeaders, "Content-Type": type, "x-upsert": "false" },
      body: bytes, signal: AbortSignal.timeout(20000),
    });
    if (!stored.ok) {
      const error = await stored.json().catch(() => ({}));
      if (stored.status !== 409 && error?.statusCode !== "409" && error?.error !== "Duplicate") {
        return reply(502, "The miniature could not be stored.");
      }
    }
    if (!await authorize("receipt")) return reply(403, "The upload could not be verified for this standee.");
    return new Response(null, { status: 204, headers: cors });
  } catch {
    return reply(503, "Miniature storage is temporarily unavailable.");
  }
});
