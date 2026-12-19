# Saved scenes, autosave and import

**Start:** `studio-interactions.js`, `studio-room-sync.js`, `studio-scene-panel.js`, `studio-scene-map-preview.js`. The [saved-scene autosave rollout](../../../SAVED-SCENE-AUTOSAVE.md) is the detailed database verification reference.

| File | Search symbols |
| --- | --- |
| studio-interactions.js | `appendImportedScene`, `ensureNamedWorkingScene`, `scheduleSceneAutosave`, `flushSceneAutosave`, `preserveDetachedDraftBeforeSceneSwitch`, `preserveSceneSwitchRecovery`, `flushOrPreserveDetachedDraft`, `loadSavedScene` |
| studio-interactions.js | `changeScenes`, `renderSceneRow`, `newSceneMap`, `mergeSceneBackup`, `preloadQueuedScenes` |
| studio-room-sync.js | `applyWorkspaceCatalog`, `refreshSceneCatalog`, `saveWorkspaceItem`, `recoverSceneAutosaveRevision`, `startRoomScene` |
| studio-engine.js | `parseBattlemapImport`, `refresh`, `remember` |
| studio-scene-panel.js | `scenePanelRead`, `renderScenes`, `renderScenePanelRuns`, `showSceneMapPreview` |

`scenes`, `sceneFolders`, `currentSceneId` and workspace catalog version are not the live room revision. A GM attached draft backs up acknowledged server state through autosave. Live revision conflicts are retryable; catalog conflicts require protection against overwriting another device. Scene switch can preserve a browser-local recovery copy if the live edits are acknowledged and local storage succeeds. Imported scenes append rather than replace the catalog.

## Preserve

- Live encounter remains authoritative; never replace it using a stale saved catalog.
- Scene switches must not silently discard unsent edits or overwrite newer catalog versions. Keep recovery copy and report blocked storage/attachment.
- Import validates format and scene IDs; preserve existing catalog records and unrelated versions.
- Preview loading and scene panel filtering should not mutate live scene or production data.

**Verify:** `node battlemap/tools/check.cjs scenes sync dungeon`. Database: local `--database` if SQL changed. Manual scene import, conflicting GM saves, reload/recovery, switch with pending edits and published/unpublished scene handling.
