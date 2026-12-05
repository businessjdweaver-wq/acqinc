# Validate DM movement previews

Use a disposable Battlemap environment with the preview authorization migration and relay configured. Use one GM and four player profiles with assigned standees. Start with the same saved scene, clients, renderer, camera and device pixel ratio for each run. Open each player in a separate browser profile so the GM and players have independent room tickets.

## Multiplayer checks

1. Join as the GM and four players. Verify **Player paths** starts on for the GM. Plan a route with two waypoints. Compare the GM path, destination footprint, character label and total distance with the player's plan. Check that the committed standee remains at the origin for the GM until the player confirms.
2. Adjust the destination, then cancel. The preview should clear and the committed standee should stay put. Repeat and confirm. The preview should clear promptly and ordinary movement sync should commit the destination. Ping during the test and verify existing ping behavior.
3. Plan with all four players at once. Verify the GM can distinguish their paths by color and label. Check player socket frames in DevTools. They should contain no other player's movement previews. Move a player to another encounter and verify that the original GM view receives no preview for that encounter.
4. Test a large standee, a raised platform, stairs, a ladder, a bridge and flying altitude. Pan, orbit and zoom while planning. Check that the route and footprint stay registered to the scene. Toggle paths off and on during planning.
5. Cancel, refresh, disconnect, transfer scenes, delete the standee and remove its controller access in separate runs. Check for ghost paths after each case. Reconnect and start a new gesture. Repeat with stalled traffic to exercise expiry. Use the relay tests for malformed packets and sequence replay because WebSocket preserves order on a single connection.

## Measure performance

1. Capture a baseline with the relay endpoint unset. With four players, repeat the same 30-second planning sequence, including stable pauses. Record GM frame durations and the existing room-sync/ping traffic.
2. Repeat with the relay enabled and the toggle on. Compare median and p95 GM frame time. Capture WebSocket frames for the GM and players, separate route updates from start, end and heartbeat, and total UTF-8 payload bytes across the same interval. The steady-state target is at most 40 route updates per second across four players, plus lifecycle traffic. Report payload bytes separately from WebSocket and TLS overhead.
3. Inspect database statements or API metrics for the same time window. Preview authorization is a bounded read. Expect zero preview writes and zero additional scene, event or autosave writes while planning. Check the GM browser profile for overlay paints without full-scene, lighting, fog, LOS or collision work driven by relay packets.
4. Record the results with scene size, browser and renderer settings. Repeat with the DM toggle off as a control for overlay drawing cost.
