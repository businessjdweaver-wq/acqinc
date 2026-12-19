# Character resources, journal pins and player notes

**Start:** `studio-resources.js`, `studio-resources-model.js`, `studio-interactions.js`, `studio-room-sync.js`.

| File | Search symbols |
| --- | --- |
| studio-resources-model.js | `validateResourceCounters`, `addResourcePresets`, `addSelectedResourcePresets`, `resetResourceCounters` |
| studio-resources.js | `canManageToken`, `renderResourceBar`, `updateResourceBar`, `dockResourceBar`, `popOutResourceBar`, `adjustResourceBar`, `updateCharacterResourceBar` |
| studio-interactions.js | `canEditPlayerNote`, `savePlayerNote`, `canUseJournal`, `journalVisibility`, `currentPlayerJournalPins`, `updateJournalAudience`, `setJournalReveal`, `updateJournalPresentation`, `drawJournalPins` |
| studio-room-sync.js | `publicJournalPin`, `roomSnapshot`, `playerRoomView`, `syncRoomOnce` |

Resource model validation and presets are distinct from editing/docked/pop-out UI. Resource/character actions require token management permissions; keep local UI state apart from server records. Journal has private authored pins, public projections, selective audience data and image presentation. The player pin list merges shared IDs with scene-scoped private audience data; don't leak original private descriptions by serializing authored pins straight into public snapshots. Player notes have separate authorization and draft scene/profile checks.

## Preserve

- Resource counters and bar updates reflect intended token/character and permissions, including detached windows.
- GM-only notes, reveal modes, selective audiences, and presentation-only data must stay distinct. Player reveal must not expose unapproved descriptions/images.
- Late audience data must not cross scenes; note edits must respect ownership and paused state.

**Verify:** `node battlemap/tools/check.cjs resources sync`; database changes use `--database`. Manually test GM vs intended/not-intended player audience, flags visibility modes, scene switch, resource edit and pop-out.
