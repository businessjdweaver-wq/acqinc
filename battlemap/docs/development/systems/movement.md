# Movement, hover, collision and ceiling

**Start:** `studio-movement-geometry.js` support/collision/carry declarations, `studio-engine.js` gesture handlers; `studio-movement-preview.js` temporary multiplayer channel; `studio-ceiling-movement.js` ceiling helpers.

## Entry points

| File | Search symbols |
| --- | --- |
| studio-engine.js | `candidate`, `hit`, `basePoint`, `shadowLevel`, `flightSurfaceAt` |
| studio-movement-geometry.js | `standeeLocalFloor`, `standeeLandingPosition`, `resolveGroundedSlab` |
| studio-movement-geometry.js | `movementInterval`, `movementTerrainBlock`, `flightPrismInterval`, `flightTerrainBlocker`, `movementSegment`, `carrySegment`, `validCarryDestination` |
| studio-engine.js | `routeWithDetours`, `movementBlocked` |
| studio-engine.js | `updateCarry`, `commitCarry`, `moveRoomStandee`, `adjustStandeeAltitude`, `beginStandeeAltitudeDrag`, `finishStandeeAltitudeDrag` |
| studio-ceiling-movement.js | `ceilingHeadroomFt`, `ceilingFlightFits`, `ceilingAltitudeLimitFt`, `ceilingCombatReminder` |
| studio-movement-preview.js | `sendMovementPreview`, `endMovementPreview`, `receiveMovementPreview`, `movementPreviewOwnsCarry` |

Picking/candidate geometry derives a position from pointer and surface; carry/route validation checks physical terrain, walls, openings, and movement cost, then `commitCarry` validates before committing. `moveRoomStandee` submits room ID and coordinates to the server. Preview drawing is transient; confirmed movement must follow the server/room contract. The world is grid based (5 feet per grid unit); a token's z, its local support height and displayed hover above support are different quantities. `standeeVisionBase` adjusts optical origin only.

## Preserve

- Absolute flying altitude stays constant during horizontal movement unless an obstacle forces a stop/change or the user manually adjusts altitude. Report hover relative to current support.
- Grounded support should not depend on projected face order or fog. Prevent inadvertent falls through seams; ALT is an intentional squeeze override, not a global permission bypass.
- Preserve ceiling limits, stair/bridge transitions, player ownership, paused state and pending movement acknowledgments.

**Verify:** `node battlemap/tools/check.cjs movement sync` (includes standalone hover assertions). Manually exercise raised-to-lower and lower-to-raised hover, elevation controls, narrow doors, ceiling and a remote move preview followed by confirmation/cancel.
