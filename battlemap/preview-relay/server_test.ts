import {
  forwardToMatchingGms,
  type RelayPeer,
  validPayload,
} from "./server.ts";

const peer = { standees: ["token-1"] };
const message = {
  type: "update",
  gesture: "g1",
  seq: 1,
  standeeId: "token-1",
  points: [[0, 1, 2]],
  distance: 1,
};

Deno.test("accepts a bounded update for an authorized standee", () => {
  if (!validPayload(message, peer)) throw new Error("valid update rejected");
});

Deno.test("rejects a standee outside the server authorization whitelist", () => {
  if (validPayload({ ...message, standeeId: "other" }, peer)) {
    throw new Error("unauthorized standee accepted");
  }
});

Deno.test("rejects malformed or unbounded coordinates", () => {
  for (
    const points of [
      [[0, 1]],
      [[0, Infinity, 2]],
      Array.from({ length: 65 }, () => [0, 0, 0]),
    ]
  ) {
    if (validPayload({ ...message, points }, peer)) {
      throw new Error("invalid point set accepted");
    }
  }
});

Deno.test("rejects unknown message types, bad sequence numbers, and excessive distance", () => {
  for (
    const change of [{ type: "chat" }, { seq: -1 }, { seq: 1.2 }, {
      distance: 1_000_001,
    }]
  ) {
    if (validPayload({ ...message, ...change }, peer)) {
      throw new Error("invalid field accepted");
    }
  }
});

Deno.test("routes simulated four-player traffic only to authorized matching GMs", () => {
  const recipients: unknown[][] = [];
  const makePeer = (
    role: "gm" | "player",
    sender: string,
    sceneId = "scene-a",
    scope = "room-a",
  ): RelayPeer => ({
    auth: { scope, role, sender, standees: ["token-1"] },
    sceneId,
    connection: sender,
    ticket: "ticket-123",
    lastSeen: Date.now(),
    lastSeq: -1,
    leaseUntil: Date.now() + 10_000,
    checkedAt: Date.now(),
    closed: false,
    messageQueue: Promise.resolve(),
    queuedMessages: 0,
    startTimes: [],
    socket: {
      readyState: WebSocket.OPEN,
      bufferedAmount: 0,
      send: (value: string) => recipients.push([sender, JSON.parse(value)]),
      close: () => {},
    } as unknown as WebSocket,
  });
  const players = Array.from(
    { length: 4 },
    (_, i) => makePeer("player", `p${i}`),
  );
  const peers = [
    ...players,
    makePeer("gm", "gm-a"),
    makePeer("gm", "gm-other-scene", "scene-b"),
    makePeer("gm", "gm-other-scope", "scene-a", "room-b"),
  ];
  const started = performance.now();
  let deliveries = 0;
  for (let i = 0; i < 1_000; i++) {
    for (const player of players) {
      deliveries += forwardToMatchingGms(peers, player, {
        type: "update",
        seq: i,
        sender: player.auth.sender,
      });
    }
  }
  const elapsed = performance.now() - started;
  if (deliveries !== 4_000 || recipients.length !== 4_000) {
    throw new Error(
      `expected 4000 deliveries, got ${deliveries}/${recipients.length}`,
    );
  }
  if (elapsed > 5_000) {
    throw new Error(
      `routing simulation unexpectedly slow: ${elapsed.toFixed(0)}ms`,
    );
  }
  if (
    recipients.some(([, packet]) =>
      !packet || typeof packet !== "object" ||
      !(packet as { sender?: string }).sender?.startsWith("p")
    )
  ) throw new Error("unexpected routing recipient/payload");
});
