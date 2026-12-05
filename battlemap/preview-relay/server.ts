const MAX_MESSAGE_BYTES = 16_384;
const MAX_JOIN_BYTES = 4_608;
const ROOM_TICKET =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_POINTS = 64;
const MAX_AUTHENTICATED = 256;
const MAX_UNAUTHENTICATED = 128;
const REVALIDATE_MS = 1_000;
const LEASE_MS = 5_000;
const UPDATE_INTERVAL_MS = 100;
const HEARTBEAT_INTERVAL_MS = 4_000;
const IDLE_TIMEOUT_MS = 120_000;
const SEND_BUFFER_LIMIT = 64 * 1024;

type Authorization = {
  scope: string;
  role: "gm" | "player";
  sender: string;
  standees: string[];
};
type Gesture = {
  id: string;
  seq: number;
  standeeId: string;
  points: number[][];
  distance: number;
  lastUpdate: number;
  lastHeartbeat: number;
  lastActivity: number;
  signature: string;
};
export type RelayPeer = {
  socket: WebSocket;
  auth: Authorization;
  sceneId: string;
  connection: string;
  ticket: string;
  lastSeen: number;
  lastSeq: number;
  gesture?: Gesture;
  leaseUntil: number;
  checkedAt: number;
  closed: boolean;
  timer?: number;
  refreshing?: Promise<boolean>;
  messageQueue: Promise<void>;
  queuedMessages: number;
  startTimes: number[];
};
type Peer = RelayPeer;
const rooms = new Map<string, Set<Peer>>();
const senderUpdateAt = new Map<string, number>();
let unauthenticated = 0;

function validAuth(value: unknown): value is Authorization {
  if (!value || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  return typeof a.scope === "string" && a.scope.length > 0 &&
    a.scope.length <= 256 &&
    (a.role === "gm" || a.role === "player") && typeof a.sender === "string" &&
    a.sender.length > 0 && a.sender.length <= 256 &&
    Array.isArray(a.standees) && a.standees.length <= 128 &&
    a.standees.every((x) =>
      typeof x === "string" && x.length > 0 && x.length <= 256
    );
}

async function authorize(
  ticket: string,
  sceneId: string,
): Promise<Authorization | null> {
  const base = Deno.env.get("SUPABASE_URL"),
    key = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!base || !key) throw new Error("Relay authorization is not configured");
  const upstream = new URL(base);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    upstream.hostname,
  );
  if (
    upstream.protocol !== "https:" &&
    !(loopback && upstream.protocol === "http:")
  ) {
    throw new Error("Authorization requires HTTPS");
  }
  const response = await fetch(
    new URL("/rest/v1/rpc/battlemap_preview_authorize", upstream),
    {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json", apikey: key },
      body: JSON.stringify({ ticket, requested_scene: sceneId }),
      signal: AbortSignal.timeout(4_000),
    },
  );
  if (!response.ok) return null;
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return null;
  }
  if (Array.isArray(data)) data = data[0];
  return validAuth(data)
    ? { ...data, standees: [...new Set(data.standees)].sort() }
    : null;
}

function wireFor(
  peer: Peer,
  gesture: Gesture,
  type: "start" | "update" | "end",
  seq = gesture.seq,
) {
  return {
    type,
    gesture: gesture.id,
    seq,
    standeeId: gesture.standeeId,
    points: gesture.points,
    distance: gesture.distance,
    sender: peer.auth.sender,
    connection: peer.connection,
  };
}

function send(peer: Peer, value: unknown): boolean {
  if (
    peer.closed || peer.socket.readyState !== WebSocket.OPEN ||
    (peer.socket.bufferedAmount ?? 0) > SEND_BUFFER_LIMIT
  ) {
    close(peer, 1013, "preview receiver is unavailable");
    return false;
  }
  try {
    peer.socket.send(JSON.stringify(value));
    peer.lastSeen = Date.now();
    return true;
  } catch {
    close(peer, 1011, "socket send failed");
    return false;
  }
}

export function forwardToMatchingGms(
  peers: Iterable<Peer>,
  source: Peer,
  payload: unknown,
): number {
  let sent = 0;
  for (const target of peers) {
    if (
      target === source || target.closed || target.auth.role !== "gm" ||
      target.auth.scope !== source.auth.scope ||
      target.sceneId !== source.sceneId
    ) continue;
    if (target.leaseUntil < Date.now()) {
      close(target, 1008, "preview authorization expired");
      continue;
    }
    if (send(target, payload)) sent++;
  }
  return sent;
}

async function refresh(peer: Peer): Promise<boolean> {
  if (peer.refreshing) return peer.refreshing;
  if (peer.closed) return false;
  if (peer.leaseUntil >= Date.now() + 1_000) return true;
  peer.refreshing = (async () => {
    try {
      const fresh = await authorize(peer.ticket, peer.sceneId);
      if (!fresh || !sameAuth(fresh, peer.auth)) {
        close(peer, 1008, "preview permission changed");
        return false;
      }
      peer.checkedAt = Date.now();
      peer.leaseUntil = peer.checkedAt + LEASE_MS;
      return true;
    } catch {
      close(peer, 1011, "authorization unavailable");
      return false;
    }
  })();
  try {
    return await peer.refreshing;
  } finally {
    peer.refreshing = undefined;
  }
}

function emitEnd(peer: Peer) {
  if (!peer.gesture) return;
  const gesture = peer.gesture;
  const end = {
    ...wireFor(
      peer,
      gesture,
      "end",
      Math.max(peer.lastSeq + 1, gesture.seq + 1),
    ),
    points: [],
    distance: 0,
  };
  peer.lastSeq = end.seq;
  const members = rooms.get(peer.auth.scope);
  if (members) forwardToMatchingGms(members, peer, end);
  peer.gesture = undefined;
}

function close(peer: Peer, code = 1008, reason = "preview access ended") {
  if (peer.closed) return;
  emitEnd(peer);
  peer.closed = true;
  clearInterval(peer.timer);
  rooms.get(peer.auth.scope)?.delete(peer);
  if (rooms.get(peer.auth.scope)?.size === 0) rooms.delete(peer.auth.scope);
  if (
    ![...(rooms.get(peer.auth.scope) ?? [])].some((p) =>
      p.auth.sender === peer.auth.sender
    )
  ) senderUpdateAt.delete(`${peer.auth.scope}\0${peer.auth.sender}`);
  try {
    peer.socket.close(code, reason);
  } catch { /* socket already closed */ }
}

export function validPayload(
  value: Record<string, unknown>,
  auth: Pick<Authorization, "standees">,
): boolean {
  return (value.type === "start" || value.type === "update" ||
    value.type === "end") &&
    typeof value.gesture === "string" && value.gesture.length > 0 &&
    value.gesture.length <= 80 &&
    Number.isSafeInteger(value.seq) && (value.seq as number) >= 0 &&
    (value.seq as number) < Number.MAX_SAFE_INTEGER &&
    typeof value.standeeId === "string" &&
    auth.standees.includes(value.standeeId) &&
    Array.isArray(value.points) && value.points.length <= MAX_POINTS &&
    (value.type === "end" || value.points.length > 0) &&
    value.points.every((p) =>
      Array.isArray(p) && p.length === 3 &&
      p.every((n) =>
        typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1_000_000
      )
    ) &&
    typeof value.distance === "number" && Number.isFinite(value.distance) &&
    value.distance >= 0 && value.distance <= 1_000_000;
}

async function handlePayload(peer: Peer, value: unknown) {
  if (
    peer.closed || peer.auth.role !== "player" || !value ||
    typeof value !== "object" || Array.isArray(value)
  ) return close(peer, 1008, "preview authorization expired");
  const input = value as Record<string, unknown>;
  if (!validPayload(input, peer.auth)) {
    return close(peer, 1008, "invalid preview message");
  }
  const type = input.type as "start" | "update" | "end",
    seq = input.seq as number;
  if (seq <= peer.lastSeq) return;
  if (
    (type === "start" && peer.gesture) ||
    (type !== "start" &&
      (!peer.gesture || peer.gesture.id !== input.gesture ||
        peer.gesture.standeeId !== input.standeeId))
  ) return;
  if (type !== "start" && seq <= peer.gesture!.seq) return;
  if (peer.gesture && input.standeeId !== peer.gesture.standeeId) {
    return close(peer, 1008, "standee changed during preview");
  }
  const members = rooms.get(peer.auth.scope);
  const receivers = [...(members ?? [])].filter((target) =>
    !target.closed && target.auth.role === "gm" &&
    target.sceneId === peer.sceneId
  );
  const originalGesture = peer.gesture;
  if (!(await refresh(peer))) return;
  await Promise.all(receivers.map(refresh));
  if (peer.closed || peer.gesture !== originalGesture) return;
  const points = input.points as number[][],
    distance = input.distance as number;
  const signature = JSON.stringify({
    gesture: input.gesture,
    standeeId: input.standeeId,
    points,
    distance,
  });
  const now = Date.now();
  if (type === "start") {
    peer.startTimes = peer.startTimes.filter((at) => now - at < 1_000);
    if (peer.startTimes.length >= 10) {
      return close(peer, 1008, "preview start rate exceeded");
    }
    peer.startTimes.push(now);
  }
  if (
    type === "update" && (
      (signature === peer.gesture!.signature &&
        now - peer.gesture!.lastHeartbeat < HEARTBEAT_INTERVAL_MS) ||
      (signature !== peer.gesture!.signature &&
        now - peer.gesture!.lastUpdate < UPDATE_INTERVAL_MS)
    )
  ) {
    peer.gesture!.seq = seq;
    peer.gesture!.lastActivity = now;
    peer.lastSeq = seq;
    return;
  }
  if (type === "update") {
    const key = `${peer.auth.scope}\0${peer.auth.sender}`,
      last = senderUpdateAt.get(key) ?? 0;
    if (now - last < UPDATE_INTERVAL_MS) {
      peer.gesture!.seq = seq;
      peer.gesture!.lastActivity = now;
      peer.lastSeq = seq;
      return;
    }
    senderUpdateAt.set(key, now);
  }
  peer.lastSeq = seq;
  if (type === "start") {
    peer.gesture = {
      id: input.gesture as string,
      seq,
      standeeId: input.standeeId as string,
      points,
      distance,
      lastUpdate: now,
      lastHeartbeat: now,
      lastActivity: now,
      signature,
    };
  } else if (peer.gesture) {
    peer.gesture.seq = seq;
    peer.gesture.points = points;
    peer.gesture.distance = distance;
    peer.gesture.signature = signature;
    peer.gesture.lastUpdate = now;
    peer.gesture.lastHeartbeat = now;
    peer.gesture.lastActivity = now;
  }
  const gesture = peer.gesture!;
  const packet = wireFor(peer, gesture, type, seq);
  if (JSON.stringify(packet).length > MAX_MESSAGE_BYTES) {
    return close(peer, 1009, "preview message too large");
  }
  if (members) forwardToMatchingGms(members, peer, packet);
  if (type === "end") peer.gesture = undefined;
}

function sameAuth(a: Authorization, b: Authorization) {
  return a.scope === b.scope && a.role === b.role && a.sender === b.sender &&
    a.standees.join("\0") === b.standees.join("\0");
}

function needsLease(peer: Peer): boolean {
  if (peer.auth.role === "player") return !!peer.gesture;
  return [...(rooms.get(peer.auth.scope) ?? [])].some((member) =>
    member.auth.role === "player" && member.sceneId === peer.sceneId &&
    !!member.gesture
  );
}

function attach(peer: Peer) {
  peer.socket.addEventListener("message", (event) => {
    peer.lastSeen = Date.now();
    if (
      typeof event.data !== "string" ||
      new TextEncoder().encode(event.data).length > MAX_MESSAGE_BYTES
    ) return close(peer, 1009, "preview message too large");
    let data: unknown;
    try {
      data = JSON.parse(event.data);
    } catch {
      return close(peer, 1008, "invalid JSON");
    }
    if (peer.queuedMessages >= 32) {
      return close(peer, 1013, "preview message queue full");
    }
    peer.queuedMessages++;
    peer.messageQueue = peer.messageQueue.then(() => handlePayload(peer, data))
      .catch(() => close(peer, 1011, "preview processing failed")).finally(
        () => {
          peer.queuedMessages--;
        },
      );
  });
  peer.socket.addEventListener(
    "close",
    () => close(peer, 1000, "disconnected"),
  );
  peer.socket.addEventListener(
    "error",
    () => close(peer, 1011, "socket error"),
  );
  peer.timer = setInterval(async () => {
    if (peer.closed) return;
    const now = Date.now();
    if (now - peer.lastSeen > IDLE_TIMEOUT_MS) {
      return close(peer, 1001, "idle timeout");
    }
    if (peer.gesture && now - peer.gesture.lastActivity > 10_000) emitEnd(peer);
    if (!needsLease(peer)) return;
    if (now - peer.checkedAt < LEASE_MS - 1_000) return;
    await refresh(peer);
  }, REVALIDATE_MS);
}

async function join(socket: WebSocket, first: unknown, markJoined: () => void) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (!first || typeof first !== "object" || Array.isArray(first)) {
    return socket.close(1008, "join required");
  }
  const value = first as Record<string, unknown>;
  if (
    value.type !== "join" || typeof value.ticket !== "string" ||
    !ROOM_TICKET.test(value.ticket) ||
    typeof value.sceneId !== "string" || !value.sceneId ||
    value.sceneId.length > 256
  ) return socket.close(1008, "invalid join");
  let auth: Authorization | null;
  try {
    auth = await authorize(value.ticket, value.sceneId);
  } catch {
    return socket.close(1011, "authorization unavailable");
  }
  if (socket.readyState !== WebSocket.OPEN) return;
  if (!auth) return socket.close(1008, "preview denied");
  if (
    [...rooms.values()].reduce((n, r) => n + r.size, 0) >= MAX_AUTHENTICATED
  ) return socket.close(1013, "relay busy");
  const peer: Peer = {
    socket,
    auth,
    sceneId: value.sceneId,
    connection: crypto.randomUUID(),
    ticket: value.ticket,
    lastSeen: Date.now(),
    lastSeq: -1,
    leaseUntil: Date.now() + LEASE_MS,
    checkedAt: Date.now(),
    closed: false,
    messageQueue: Promise.resolve(),
    queuedMessages: 0,
    startTimes: [],
  };
  const room = rooms.get(auth.scope) ?? new Set<Peer>();
  room.add(peer);
  rooms.set(auth.scope, room);
  markJoined();
  attach(peer);
  if (!send(peer, { type: "ready" })) return;
  if (auth.role === "gm") {
    for (const player of room) {
      if (
        player !== peer && player.auth.role === "player" &&
        player.sceneId === peer.sceneId && player.gesture && !player.closed
      ) {
        if (player.leaseUntil < Date.now()) {
          close(player, 1008, "preview authorization expired");
        } else send(peer, wireFor(player, player.gesture, "start"));
      }
    }
  }
}

export function handler(request: Request): Response {
  const url = new URL(request.url);
  if (
    request.method !== "GET" || url.pathname !== "/preview" ||
    request.headers.get("upgrade")?.toLowerCase() !== "websocket"
  ) return new Response("Not found", { status: 404 });
  const origins = (Deno.env.get("PREVIEW_ALLOWED_ORIGINS") ?? "").split(",")
    .map((x) => x.trim()).filter(Boolean);
  if (
    !origins.length || !origins.includes(request.headers.get("origin") ?? "")
  ) return new Response("Origin denied", { status: 403 });
  if (unauthenticated >= MAX_UNAUTHENTICATED) {
    return new Response("Relay busy", { status: 503 });
  }
  const { socket, response } = Deno.upgradeWebSocket(request);
  unauthenticated++;
  let joined = false, done = false;
  const finish = () => {
    if (!done) {
      done = true;
      unauthenticated--;
    }
  };
  const timeout = setTimeout(() => {
    if (!joined) socket.close(1008, "join timeout");
  }, 5_000);
  socket.addEventListener("close", () => {
    clearTimeout(timeout);
    finish();
  });
  socket.addEventListener("message", (event) => {
    if (joined) return;
    if (
      typeof event.data !== "string" ||
      new TextEncoder().encode(event.data).length > MAX_JOIN_BYTES
    ) {
      finish();
      return socket.close(1009, "join too large");
    }
    joined = true;
    let first: unknown;
    try {
      first = JSON.parse(event.data);
    } catch {
      finish();
      return socket.close(1008, "invalid join");
    }
    void join(socket, first, () => {
      clearTimeout(timeout);
      finish();
    });
  });
  return response;
}

if (import.meta.main) Deno.serve(handler);
