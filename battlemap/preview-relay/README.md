# Battlemap preview relay

Standalone Deno WebSocket relay for transient player movement previews. Run from this directory with:

```sh
SUPABASE_URL=https://your-project.supabase.co SUPABASE_PUBLISHABLE_KEY=your-publishable-key PREVIEW_ALLOWED_ORIGINS=https://your-app.example deno run --allow-net --allow-env server.ts
```

For staged setup, apply [the authorization migration](../../supabase/migrations/20261205134803_battlemap_preview_authorization.sql) to the staging database. Set the `battlemap-movement-preview-endpoint` meta tag in Battlemap’s HTML to the relay’s `wss://…/preview` URL before loading the page. Use `ws://localhost:8000/preview` for loopback development. The first frame is `{ "type": "join", "ticket": "…", "sceneId": "…" }`. The relay authorizes this with the `battlemap_preview_authorize` RPC. A successful client receives `{ "type": "ready" }`.

Players send `{ "type": "start"|"update"|"end", "gesture": "…", "seq": 1, "standeeId": "…", "points": [[x,y,z]], "distance": 0 }`. Only GMs authorized into the same scope and requested scene receive the whitelisted fields, with trusted `sender` and server-generated `connection` fields appended. `start` and `end` are immediate; changed updates are limited to 10Hz per sender. Sequence values increase across the connection's gestures, and one gesture may be active at a time. A reconnecting GM gets `start` snapshots for active gestures. Disconnect, revocation, and 10 seconds without client updates send a synthetic `end` with empty `points` and zero `distance`. Unchanged `update` messages refresh active-state expiry and are relayed at most once every four seconds as heartbeats. Messages are capped at 16KiB, points at 64, joins at 4.5KiB, and queued messages at 32.

Authorization is checked on join. While previews are active, fail-closed 5-second authorization leases are renewed on demand or after about four seconds during active gestures; idle sockets are not revalidated. A change to scope, role, sender, or standee permissions closes the connection. Idle sockets close after two minutes. An exact `Origin` match from `PREVIEW_ALLOWED_ORIGINS` is required. The server uses only the publishable key's `apikey` header. Tickets are kept only in relay memory for revalidation and are never returned to clients or logged. Transport must use TLS in deployment; this directory intentionally has no deployment or dependency configuration.

Membership and active gesture snapshots live in process memory, so one relay instance must handle both clients in a preview room. Do not scale this process horizontally without adding a shared routing layer. For staged rollback, stop advertising/configuring the relay WebSocket endpoint in the client and reload the client to restore ordinary movement planning; no database state is created by relay connections.

Run focused validation tests with `deno test server_test.ts`.

Run the loopback integration test with its built-in authorization fixture:

```sh
deno test --allow-net=127.0.0.1 --allow-env=SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,PREVIEW_ALLOWED_ORIGINS server_integration_test.ts
```

## Supabase-hosted transport

The browser's Supabase mode uses the `battlemap-movement-preview` Edge Function and private Realtime Broadcast. The public ping topic and its room polling remain independent. This mode needs the preview authorization and private broadcast migrations. Deploy the function with gateway JWT verification disabled because the function validates the Battlemap room ticket and scoped publishing lease.

Once staging passes, enable this mode by setting the Battlemap HTML meta tag `battlemap-movement-preview-endpoint` to `supabase` and republishing the page. Leave it empty to disable it. The GM receives a private topic derived from the active GM ticket and encounter. Players receive encrypted four-second leases bound to their room ticket, scene and standee. The function validates packets and sends them using the Realtime Broadcast HTTP API without persisting routes or changing room state. The existing client caps updates at eight per second and drops out-of-order or expired previews. The standalone relay above remains available for reference testing.
