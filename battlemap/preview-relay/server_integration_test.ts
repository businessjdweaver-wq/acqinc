import { handler } from "./server.ts";

type Packet = {
  type: string;
  sender?: string;
  seq?: number;
  distance?: number;
  points?: number[][];
};
type Client = {
  socket: WebSocket;
  packets: Packet[];
  closed: Promise<CloseEvent>;
};

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(
  predicate: () => boolean,
  message: string,
  timeout = 2000,
) {
  const deadline = performance.now() + timeout;
  while (!predicate() && performance.now() < deadline) await pause(10);
  check(predicate(), message);
}

Deno.test("four players stream bounded previews to their GM over real sockets", async () => {
  const origin = "http://battlemap.test";
  const ticketFor = (n: number) =>
    `14100000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const grants = new Map<
    string,
    { sceneId: string; role: string; sender: string; standees: string[] }
  >([
    [ticketFor(0), { sceneId: "a", role: "gm", sender: "GM", standees: [] }],
    [ticketFor(5), {
      sceneId: "b",
      role: "gm",
      sender: "Other GM",
      standees: [],
    }],
  ]);
  for (let n = 1; n <= 4; n++) {
    grants.set(ticketFor(n), {
      sceneId: "a",
      role: "player",
      sender: `Player ${n}`,
      standees: [`standee-${n}`],
    });
  }

  let authorizationReads = 0;
  const stop = new AbortController();
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, signal: stop.signal, onListen() {} },
    async (request) => {
      if (new URL(request.url).pathname === "/preview") return handler(request);
      check(
        request.method === "POST" &&
          new URL(request.url).pathname ===
            "/rest/v1/rpc/battlemap_preview_authorize",
        "only authorization is sent to the database endpoint",
      );
      authorizationReads++;
      const { ticket, requested_scene } = await request.json();
      const grant = grants.get(ticket);
      return Response.json(
        grant?.sceneId === requested_scene
          ? {
            scope: `scope-${requested_scene}`,
            role: grant!.role,
            sender: grant!.sender,
            standees: grant!.standees,
          }
          : null,
      );
    },
  );
  const base = `127.0.0.1:${server.addr.port}`;
  const env = {
    SUPABASE_URL: `http://${base}`,
    SUPABASE_PUBLISHABLE_KEY: "test-key",
    PREVIEW_ALLOWED_ORIGINS: origin,
  };
  const prior = new Map(
    Object.keys(env).map((key) => [key, Deno.env.get(key)]),
  );
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const clients: Client[] = [];
  async function connect(n: number, sceneId: string) {
    const socket = new WebSocket(`ws://${base}/preview`, {
      headers: { origin },
    });
    const packets: Packet[] = [];
    const closed = new Promise<CloseEvent>((resolve) =>
      socket.addEventListener("close", resolve, { once: true })
    );
    socket.addEventListener(
      "message",
      (event) => packets.push(JSON.parse(event.data)),
    );
    socket.addEventListener(
      "open",
      () =>
        socket.send(
          JSON.stringify({ type: "join", sceneId, ticket: ticketFor(n) }),
        ),
      { once: true },
    );
    const client = { socket, packets, closed };
    clients.push(client);
    if (n <= 5) {
      await until(
        () => packets.some((packet) => packet.type === "ready"),
        "authorized socket did not become ready",
      );
    }
    return client;
  }
  const send = (
    client: Client,
    n: number,
    type: string,
    seq: number,
    distance: number,
  ) => {
    client.socket.send(JSON.stringify({
      type,
      gesture: `gesture-${n}`,
      seq,
      standeeId: `standee-${n}`,
      points: [[0.5, 0.5, 0], [1, 1, 2], [2.347, n, 2]],
      distance,
    }));
  };

  try {
    const gm = await connect(0, "a"), otherGm = await connect(5, "b");
    const players = await Promise.all([1, 2, 3, 4].map((n) => connect(n, "a")));
    const denied = await connect(99, "a");
    await until(
      () => denied.socket.readyState === WebSocket.CLOSED,
      "unknown ticket did not close",
    );
    check(
      (await denied.closed).code === 1008,
      "unknown ticket must fail closed",
    );
    const readsAtStart = authorizationReads;
    const trafficStart = performance.now();
    players.forEach((client, index) => send(client, index + 1, "start", 1, 0));
    await until(
      () => gm.packets.filter((packet) => packet.type === "start").length === 4,
      "one start per player",
    );
    for (let sample = 1; sample <= 10; sample++) {
      await pause(110);
      players.forEach((client, index) => {
        send(client, index + 1, "update", sample * 2, sample);
        send(client, index + 1, "update", sample * 2 + 1, sample + 0.5);
      });
    }
    await until(
      () =>
        gm.packets.filter((packet) => packet.type === "update").length >= 32,
      "steady updates must reach the GM",
    );
    const elapsed = (performance.now() - trafficStart) / 1000;
    const updates = gm.packets.filter((packet) => packet.type === "update");
    check(updates.length <= 40, "extra burst updates exceed the cap");
    check(
      new Set(updates.map((packet) => packet.sender)).size === 4,
      "all four players appear",
    );
    check(
      updates.every((packet) => packet.points?.[1]?.[2] === 2),
      "elevation was preserved",
    );
    check(
      otherGm.packets.every((packet) => packet.type === "ready"),
      "another scene must never receive previews",
    );
    check(
      players.every((client) =>
        client.packets.every((packet) => packet.type === "ready")
      ),
      "players must never receive previews",
    );
    check(
      authorizationReads === readsAtStart,
      "the update burst incurred no additional database authorization",
    );
    const bytes = updates.reduce(
      (sum, packet) =>
        sum + new TextEncoder().encode(JSON.stringify(packet)).length,
      0,
    );
    console.log(
      `Four-player relay: ${updates.length} update frames / ${bytes} UTF-8 payload bytes in ${
        elapsed.toFixed(2)
      }s, 0 update-triggered authorization reads`,
    );

    send(players[0], 1, "end", 22, 10);
    send(players[0], 1, "start", 1, 0);
    send(players[0], 1, "update", 23, 90);
    await until(
      () =>
        gm.packets.some((packet) =>
          packet.type === "end" && packet.sender === "Player 1"
        ),
      "confirm/cancel end must arrive",
    );
    players[1].socket.close();
    await until(
      () =>
        gm.packets.some((packet) =>
          packet.type === "end" && packet.sender === "Player 2"
        ),
      "disconnect must deliver synthetic end",
    );
    check(
      !gm.packets.some((packet) => packet.distance === 90),
      "a finished gesture cannot restart via replay",
    );

    grants.get(ticketFor(3))!.standees = [];
    await until(
      () =>
        gm.packets.some((packet) =>
          packet.type === "end" && packet.sender === "Player 3"
        ),
      "removed standee permission must clear the preview",
      7500,
    );
    await until(
      () => players[2].socket.readyState === WebSocket.CLOSED,
      "revoked socket did not close",
    );
    check(
      (await players[2].closed).code === 1008,
      "revoked player socket must close",
    );
  } finally {
    for (const client of clients) {
      if (client.socket.readyState < WebSocket.CLOSING) client.socket.close();
    }
    stop.abort();
    await server.finished;
    for (const [key, value] of prior) {
      value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
    }
  }
});
