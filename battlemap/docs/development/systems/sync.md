# Room synchronization and live revisions

**Start:** `studio-room-sync.js`; only follow local callers into engine, interactions and preview as needed.

| File | Search symbols |
| --- | --- |
| studio-room-sync.js | `roomRpc`, `ownsRoomStandee`, `roomSnapshot`, `sceneDelta`, `canonicalSceneValue`, `scheduleRoomPatch`, `flushRoomPatch`, `publishRoom` |
| studio-room-sync.js | `applyRoomEvents`, `applySceneChange`, `mergeRoomToken`, `mergeRoomOpeningState`, `hasCompleteRoomDeltas`, `reconcileRoomPatchSnapshot`, `pollRoom`, `syncRoomOnce` |
| studio-room-sync.js | `recoverSceneAutosaveRevision`, `startRoomScene`, `enterRoom`, `leaveRoom`, `reconnectSavedGmSession` |
| studio-engine.js | `remember`, `refresh`, `moveRoomStandee`, `commitCarry` |
| studio-movement-preview.js | `movementPreviewSyncSession`, `publishMovementPreview`, `renewMovementPreviewLease`, `movementPreviewDisconnect` |

GM changes: record history, schedule patch only for attached current scene with a baseline, compute item changes over pieces/tokens/areas keyed by roomId, submit expected revision. Incoming poll/event/snapshot merges against baseline, detects revision gaps and reconciles an acknowledged patch before advancing state. Polling and realtime are related delivery mechanisms, not independent authorities. Preview leases are transient, separate from durable room movement.

Key state: `roomProfile` ticket and role, `roomState.sceneId`, `currentSceneId`, `roomRevision`, `roomCursor`, `roomBaseline`, `roomPatchPending`, `roomPatchAcknowledged`, `roomDraftAttached`. Async responses can become stale on scene switch or sign-out; check context before applying. Avoid replacing local modified fields with older snapshots.

## Preserve

- Server authorization, ownership, scene identity and version checks; do not trust client UI as sole enforcement.
- Acknowledgment remains pending until reconciled; no stale poll reversion or lost concurrent changes.
- Lighting-only patches preserve geometry; remote preview is not a committed move.
- A shared refresh must not indiscriminately rebuild independent controls or character sheet state.

**Verify:** `node battlemap/tools/check.cjs sync movement scenes lighting`; SQL changes use `--database`. Manual two-client tests in disposable room: simultaneous distinct updates, delayed acknowledgment, reconnect, switch scene, invalid ticket, player permissions. Keep catalog persistence separate per [scenes](scenes.md).
