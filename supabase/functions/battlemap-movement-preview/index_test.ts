import { handle } from "./index.ts";

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(message);
};

Deno.test("scoped preview leases route packets privately without per-packet authorization RPCs", async () => {
  const gm = crypto.randomUUID(), player = crypto.randomUUID();
  const requests: Array<Record<string, unknown>> = [];
  const topic = "battlemap-preview:fixture";
  const originalFetch = globalThis.fetch;
  const env = {
    SUPABASE_URL: "https://staging.test",
    SUPABASE_SERVICE_ROLE_KEY: "fixture",
    SUPABASE_ANON_KEY: "public-fixture",
  };
  const previous = new Map(
    Object.keys(env).map((key) => [key, Deno.env.get(key)]),
  );
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  let reads = 0;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(String((init as { body?: unknown })?.body));
    if (String(url).endsWith("/rest/v1/rpc/battlemap_preview_route")) {
      reads++;
      return Response.json(
        body.requested_scene !== "scene-a"
          ? null
          : body.ticket === gm
          ? { role: "gm", topic }
          : body.ticket === player
          ? { role: "player", sender: "Ari", topic, standees: ["owned"] }
          : null,
      );
    }
    assert(
      String(url).endsWith("/realtime/v1/api/broadcast"),
      "only the Broadcast endpoint handles packets",
    );
    requests.push(...body.messages);
    return new Response(null, { status: 204 });
  };
  const request = (
    body: unknown,
    origin = "https://businessjdweaver-wq.github.io",
  ) =>
    handle(
      new Request(
        "https://staging.test/functions/v1/battlemap-movement-preview",
        {
          method: "POST",
          headers: { origin },
          body: JSON.stringify(body),
        },
      ),
    );
  try {
    const gmRoute = await request({
      action: "join",
      ticket: gm,
      sceneId: "scene-a",
    });
    assert(
      (await gmRoute.json()).topic === topic,
      "authorized GM receives the exact topic",
    );
    assert(
      (await request({ action: "join", ticket: player, sceneId: "scene-a" }))
        .status === 403,
      "players cannot retrieve the topic",
    );
    assert(
      (await request({
        action: "lease",
        ticket: player,
        sceneId: "scene-a",
        standeeId: "other",
      })).status === 403,
      "unowned standee",
    );
    const res = await request({
      action: "lease",
      ticket: player,
      sceneId: "scene-a",
      standeeId: "owned",
    });
    const grant = await res.json();
    assert(
      res.status === 200 && typeof grant.lease === "string" &&
        !("topic" in grant),
      "player lease conceals topic",
    );
    const packet = {
      type: "start",
      gesture: crypto.randomUUID(),
      connection: crypto.randomUUID(),
      seq: 1,
      standeeId: "owned",
      points: [[0, 0, 0], [1, 1, 2]],
      distance: 5,
      sender: "forged",
    };
    const envelope = {
      action: "publish",
      ticket: player,
      sceneId: "scene-a",
      lease: grant.lease,
      packet,
    };
    const baseline = reads;
    assert(
      (await request(envelope)).status === 204,
      "authorized publish succeeds",
    );
    assert(
      (await request({
        ...envelope,
        packet: { ...packet, type: "update", seq: 2 },
      })).status === 204,
      "updated route succeeds",
    );
    assert(
      (await request({ ...envelope, sceneId: "scene-b" })).status === 401,
      "lease cannot cross scene",
    );
    assert(
      (await request({ ...envelope, ticket: gm })).status === 401,
      "lease cannot cross session",
    );
    assert(
      (await request({ ...envelope, lease: grant.lease.slice(8) })).status ===
        401,
      "tampered lease fails closed",
    );
    assert(
      (await request({
        ...envelope,
        packet: { ...packet, standeeId: "other" },
      })).status === 400,
      "lease cannot cross standee",
    );
    assert(
      (await request(envelope, "https://other.test")).status === 403,
      "unexpected browser origin denied",
    );
    assert(
      reads === baseline && requests.length === 2,
      "route updates never query the room database",
    );
    for (const item of requests) {
      assert(
        item.private === true && item.topic === topic,
        "broadcast must be private and scene scoped",
      );
      assert(
        (item.payload as Record<string, unknown>).sender === "Ari",
        "sender comes from server authorization",
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of previous) {
      value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
    }
  }
});
