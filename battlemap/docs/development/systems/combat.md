# Targeting, area spells, combat sheets, initiative and chat

**Start:** `studio-engine.js`, `studio-interactions.js`, `studio-room-sync.js`. Split navigation by problem before reading.

| File | Search symbols |
| --- | --- |
| studio-engine.js | `collectStandeeTargetMarkers`, `targetMarkers`, `trackedTarget`, `faceTarget`, `effectiveArea`, `areaCoversStandee`, `standeeIsTargeted` |
| studio-interactions.js | `armFacingTarget`, `applyFacingTarget`, `armAreaSpell`, `areaSpellEligible`, `captureAreaSpell`, `resolveAreaSpellTarget`, `applyAreaSpellOutcomes`, `finishAreaSpellSend` |
| studio-interactions.js | `attachRollApplication`, `attachAreaSpellApplication`, `appendChatCard`, `postChat`, `renderBeyond20`, `openOwnedStandeeCombat`, `openPlayCombat`, `renderPlayerRollProfile`, `renderPlayerSpellbook`, `updatePlayCombatStats` |
| studio-engine.js | `rollStandeeInitiative`, `initiativeKeyFor`, `linkedStandee`, `updateInitiativePanel`, `captureInitiative` |
| studio-room-sync.js | `mergeRoomToken`, `applyRoomEvents`, `applyRoomInitiative`, `syncRoomOnce`, `publishInitiative` |

Target markers use token identity and visibility; areas evaluate geometry and then eligible targets/results. Do not key affected actors solely by label. Chat renders roll cards and damage/apply controls separately from casting and target selection.

Combat sheet has a selected `playCombatStandee`, request generation `ownedCombatRequest`, and `activePlayerRollProfile` scoped to ticket/scene. `openPlayCombat` builds the sheet; `updatePlayCombatStats` and `refreshPlayerCombatReadout` update readouts. Incoming room events merge token data and may call `refresh`; trace real sheet rebuild/close triggers before attributing intermittent failures to targeting. The causal link is not assumed.

## Preserve

- Area effects affect only in-area eligible, correctly identified targets; exclude unrelated/dead targets as the effect specifies.
- Unrelated remote actions must not close/rebuild an active character sheet or erase local edits; guard stale asynchronous reads by session and identity.
- Hide obscured NPCs from player initiative and preserve deliberate shared/independent initiatives. Role/ownership permission and pause rules apply to control actions.

**Verify:** `node battlemap/tools/check.cjs targeting sync standees`. Manual multiplayer check: open owned character sheet, remote target/deselect, area cast, initiative change and scene update; observe sheet and diagnostics. Test overlapping same-name standees, dead/out-of-area targets and actual roll application.
