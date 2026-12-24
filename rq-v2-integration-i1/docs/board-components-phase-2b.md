# Phase 2B — Geometric board component adapter (issue #95)

## Implemented

Nine component IDs use the existing tile primitives: destroyTiles, transformTiles, lockTiles, unlockTiles, fortifyTiles, amplifySpecials, dampenSpecials, createSpecials, flipSpecials. The JSON contract is unchanged. The strict validator rejects unsupported fields, component IDs, offsets and parameters; explicit filters enforce tile kind, relative team ownership, type, lock and fortification rules. Centers are clipped to the board and overlapping offsets deduplicated; selected center counts must match, random centers accept an injectable RNG.

Seven legacy powers now carry explicit four-level pattern overrides, instead of display-name dispatch in progressedPattern: Pin the Mechanism, Release the Catch, Raise the Bulwark, Ambush Marker, Reinforced Guard, Ivory Mirage, Unsnare. Their effective configs match the original 312 mastery baseline. Other character-specific presentation, targeting and follow-up logic has not been migrated. Legacy names are still used elsewhere in combat.

## Combat adapter interface

- planModularBoard(effect, actingTeam, centers, random) returns eligible live tiles (does not mutate).
- applyModularBoard(effect, actingTeam, centers, random) resolves a single validated geometric effect and returns changed count and resource amounts. These functions are low-level and are not an activation entry point. Use the existing combat turn/payment pipeline when the importer is integrated. Do not call plan and apply separately with independent random draws for paid casts: freeze the random choices first, then revalidate and apply. Neither function handles costs, counters, rollback, animation, targeting interaction or cast sequences.
- For destruction, removal refills the board; resolveMatches controls whether matching and cascades run afterward. Resources are one unit of the removed tile color, not awarded for a fortification layer. Locked tiles are not removed.
- Creation requires a genuinely ordinary tile. Attack, defense and energy are the only generic special kinds. Team ownership is relative to the acting team (player or enemy). Flip excludes energy tiles and does not increase strength. Special tiles linked to an enemy are excluded by default. The later optional `flipSpecials.includeLinked` permits player capture of eligible enemy-linked Attack/Defense tiles and clears their previous enemy linkage.
- Existing protected encounter objectives, countdowns, hidden/persistent effects, special ownership markers, smoke, fire, and alchemist burns are excluded via the ordinary-tile protection inventory. Dedicated objective-specific legacy behavior is unchanged.
- Explicit filters can include locks and fortification; they never bypass the protection inventory. New generic effects do not replace persistent state or resolve objectives.

## Deferred

The JSON instant generator does not yet load these components. Paid cast orchestration, preview, cancellation, multi-effect sequences, random preselection, actual end-to-end browser encounters, and runtime schema import are later gates. Movement/swap/row shifts, consumption and encounter-specific objective actions remain reserved. No three-star roster changes.

## Validation

Run node --test tests/legacy-power-baseline.test.cjs tests/modular-board-components.test.cjs and python tests/instant-character-schema.test.py from the project directory. The new Node cases execute the actual combat adapter and tileEffect in a VM with mock DOM, resource and board-settlement callbacks; they are not full encounter simulations. Test geometry, protected cells, relative ownership, strength, explicit resolution, no-op behavior, lock events and renamed legacy power mastery. The full baseline retains the original fixture; only the added catalog metadata is stripped from the definition snapshot, not the effective pattern configuration.
