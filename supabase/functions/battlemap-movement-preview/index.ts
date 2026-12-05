const origin = "https://businessjdweaver-wq.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store",
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const leaseMs = 4000;
type Grant = {
  role: "gm" | "player";
  topic: string | null;
  sender: string;
  standees: string[];
};
type Lease = {
  topic: string | null;
  sender: string;
  standeeId: string;
  expires: number;
};
const encoder = new TextEncoder();
let signingKey: Promise<CryptoKey> | undefined;
function leaseKey(key: string) {
  return signingKey ??= crypto.subtle.digest(
    "SHA-256",
    encoder.encode("battlemap-preview-lease-v1:" + key),
  )
    .then((bytes) =>
      crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
        "encrypt",
        "decrypt",
      ])
    );
}
function leaseContext(ticket: string, scene: string) {
  return encoder.encode(JSON.stringify([ticket, scene]));
}
async function makeLease(
  key: string,
  context: Uint8Array<ArrayBuffer>,
  value: Lease,
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: context },
      await leaseKey(key),
      encoder.encode(JSON.stringify(value)),
    ),
  );
  return btoa(String.fromCharCode(...iv, ...cipher));
}
async function readLease(
  key: string,
  context: Uint8Array<ArrayBuffer>,
  lease: unknown,
): Promise<Lease | null> {
  if (typeof lease !== "string" || lease.length > 4096) return null;
  try {
    const bytes = Uint8Array.from(atob(lease), (char) => char.charCodeAt(0));
    const value = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: bytes.subarray(0, 12),
            additionalData: context,
          },
          await leaseKey(key),
          bytes.subarray(12),
        ),
      ),
    ) as Lease;
    return value.expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

function reply(status: number, body?: unknown) {
  return body === undefined
    ? new Response(null, { status, headers })
    : Response.json(body, { status, headers });
}

async function parseBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0, body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 16_384) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function authorize(url: string, key: string, ticket: string, scene: string) {
  return fetch(url + "/rest/v1/rpc/battlemap_preview_route", {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ticket, requested_scene: scene }),
    signal: AbortSignal.timeout(2500),
  }).then(async (r) => r.ok ? await r.json() as Grant | null : null);
}

export function validPreview(packet: Record<string, unknown>, owned: string[]) {
  return ["start", "update", "end"].includes(String(packet.type)) &&
    typeof packet.gesture === "string" && uuid.test(packet.gesture) &&
    typeof packet.connection === "string" && uuid.test(packet.connection) &&
    Number.isSafeInteger(packet.seq) && Number(packet.seq) > 0 &&
    typeof packet.standeeId === "string" && owned.includes(packet.standeeId) &&
    typeof packet.distance === "number" && Number.isFinite(packet.distance) &&
    packet.distance >= 0 && packet.distance <= 100_000 &&
    Array.isArray(packet.points) && packet.points.length <= 64 &&
    (packet.type === "end" || packet.points.length > 0) &&
    packet.points.every((point) =>
      Array.isArray(point) && point.length === 3 &&
      point.every((n) =>
        typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1_000_000
      )
    );
}

export async function handle(req: Request) {
  if (req.headers.get("origin") !== origin) return reply(403);
  if (req.method === "OPTIONS") return reply(204);
  if (req.method !== "POST") return reply(405);
  const url = Deno.env.get("SUPABASE_URL"),
    key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply(503);
  let input;
  try {
    input = await parseBody(req);
  } catch {
    return reply(400);
  }
  if (
    typeof input?.ticket !== "string" || !uuid.test(input.ticket) ||
    typeof input.sceneId !== "string" || !input.sceneId ||
    input.sceneId.length > 256
  ) return reply(400);
  try {
    const context = leaseContext(input.ticket, input.sceneId);
    if (input.action === "join" || input.action === "lease") {
      const grant = await authorize(url, key, input.ticket, input.sceneId);
      if (!grant) return reply(403);
      if (input.action === "join") {
        if (grant.role !== "gm") return reply(403);
        return reply(200, {
          topic: grant.topic,
          anonKey: Deno.env.get("SUPABASE_ANON_KEY"),
        });
      }
      if (
        grant.role !== "player" || !grant.standees.includes(input.standeeId)
      ) return reply(403);
      const lease = await makeLease(key, context, {
        topic: grant.topic,
        sender: grant.sender,
        standeeId: input.standeeId,
        expires: Date.now() + leaseMs,
      });
      return reply(200, { lease });
    }
    if (input.action !== "publish") return reply(400);
    const grant = await readLease(key, context, input.lease);
    if (!grant) return reply(401);
    const packet = input.packet;
    if (!packet || !validPreview(packet, [grant.standeeId])) return reply(400);
    if (!grant.topic) return reply(204);
    const { type, gesture, connection, standeeId, seq, distance, points } =
      packet;
    const payload = {
      type,
      gesture,
      connection,
      standeeId,
      seq,
      distance: type === "end" ? 0 : distance,
      points: type === "end" ? [] : points,
      sender: grant.sender,
    };
    const broadcast = await fetch(url + "/realtime/v1/api/broadcast", {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{
          topic: grant.topic,
          event: "preview",
          private: true,
          payload,
        }],
      }),
      signal: AbortSignal.timeout(2500),
    });
    return reply(broadcast.ok ? 204 : 503);
  } catch {
    return reply(503);
  }
}

if (import.meta.main) Deno.serve(handle);
