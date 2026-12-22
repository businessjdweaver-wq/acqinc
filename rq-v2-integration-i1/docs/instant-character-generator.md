# Instant character generator — three-star sandbox draft v1 (issue #95)

Build I1.16.495. This is a local sandbox workflow, not an adventure roster upload or promotion of two-star characters.

## Workflow
1. In Instant chat supply this guide, [schema](../schemas/instant-character.schema.json), [component registry](power-components.json), and [sample character](../examples/instant-characters/modular-smoke.draft.json). Retrieve the current versions from the approved release branch; do not infer fields from names alone.
2. Ask for one character object or an array of characters. Keep the draft ID different from every shipped character and other local drafts (e.g. `draft-soma-rune`). Existing character art can be reused for sandbox experiments without replacing that character.
3. Open the Combat Sandbox (two-star-sandbox.html), choose Three-star, and paste the JSON or upload its file. Choose Validate and stage. All definitions are accepted together or rejected together; errors identify character, power, mastery and effect where applicable. Existing local drafts remain if validation fails.
4. Select the staged character (shown with “Draft ·” in the hero picker), pick power mastery and character level, select a three-star encounter, and launch. For a smoke test, enable full starting resources, choose the test character plus two legacy three-star heroes and a combat preset. Try all three powers; inspect payment, target cancellation, ward consumption and network ticks.
5. Drafts are local to the browser and origin; reload retains them, and clearing local drafts does not change the live roster. Keep your source JSON. Do not clear storage while an encounter is running. Import does not grant adventure rewards, and imported heroes are never loaded into live adventure admissions.

## Reusable prompt for Instant chat

> Design original independent three-star RQV2 characters using the supplied draft-v1 schema and component registry. Do not make them upgraded two-star characters. Use the art, species and subclass to motivate distinctive gameplay; avoid mechanically duplicate powers. Output valid JSON only (one object or an array). Every character has three active powers with different non-gray colors and unique power IDs. Each power has four explicit mastery levels, each with cost and 1–4 ordered effects. Use only the 35 registry components; do not invent parameters or triggers. Make power progression vary in targeting, spatial pattern, duration, count or effect composition, not just numeric strength. Each compound effect must be independently legal before payment. Use disjoint selected tiles for independent placements; do not rely on an earlier effect creating a missing target or resource. Choose a unique new character ID, a shipped three-star sprite key, and plain-text names with no straight quotes, angle brackets, ampersands or control characters. Use typographic apostrophes when necessary. Keep output within the schema bounds. Use the examples as structure, not as a template for duplicating mechanics.

## Current component vocabulary
- Board (11): destroyTiles, transformTiles, seedColor (automatic match-safe ordinary-tile coloring, color and count 1–16), lockTiles, lockSelectedTiles (choose up to count 1–8 ordinary tiles), unlockTiles (optional energyReward with color and perTile 1–5), fortifyTiles, amplifySpecials, dampenSpecials, createSpecials, flipSpecials (optional `create: {count, strength}` with ally destination and enemy Attack/Defense filter; also creates that friendly special on eligible ordinary tiles in the chosen pattern, even with no convertible specials).
- Impact (4): damage, rankedDamage, heal, revive.
- Resources (5): generateEnergy, transferEnergy (exactly one of `perPool` 1–30 or `percent` 1–100, rounded down), convertEnergy, resourceDrain, resourceImpact.
- Status and rank (6): stun, formationMove, extendCountdown, counterspell, trap (duration 1–6 enemy turns; count up to maxActive, which is at most 3), flight (caster-only duration 1–5 enemy turns; ordinary enemy match attacks skip airborne allies).
- Persistent (8): mitigate, intercept, evasion, summon (optional appearance phantom/construct and fortified boolean), shareDamage, countdown, tileNetwork, refillBias.

- Optional mastery `airborneEffects`: 1–4 complete alternative effects, replacing the normal effects while the caster is airborne; same mastery cost. Flight is not consumed by casting. Unknown damage types are not treated as melee.
- Optional passive: add one entry to a mastery level’s `passives` array: `{"component":"criticalGuard","thresholdPercent":25,"amount":10}`. It runs separately from the active cast while the hero is conscious, present and equipped. Only non-fixed enemy damage is reduced; strongest eligible guard wins.
- Pattern filters may use `special:"attackOrDefense"` to include both types, not Energy. `dampenSpecials` also accepts optional `includeLinked:true` for linked Attack/Defense tiles; other protected markers remain excluded.

Use the schema for exact parameter types, ranges and option names. No automatic character-level damage multiplier is applied to explicitly defined modular effects; ordinary match strength and HP use existing three-star rules. Defensive barriers aren't autonomous creatures. Network rewards scale by surviving unlocked anchors. Paid actions cannot silently redirect to new targets; later effects may be blocked by earlier changes. Reserved families are not authorable.

## Art and identity
The importer uses shipped three-star roster art only. Available keys: yarrow, hale, vesper, ossa, bramblemane, kesh, gannet, soma, wren, umber, tamar, cress, nacre-of-reeds, juniper, dorrin, zuri, rell, puddlewick, latch, fen. Asset existence and PNG content type are checked on import and sandbox reload. Arbitrary paths, remote images, legacy two-star art and IDs colliding with any registry/native record are rejected. Additional art requires approval and data registration before it becomes selectable. All drafts use medium creature size until a future supported size field is defined.

## Limits and verification
Up to 40 local definitions and 512,000 JSON characters. Existing IDs cannot be overwritten; clear the draft store and reimport a revised batch. Import is staged locally, never published. Runtime and schema tests cover validation, storage, loader opt-in, payment, target identity, adapters and legacy regressions. Browser end-to-end and checkpoint testing remain required before promoting drafts to live characters. No live roster is changed by this implementation.
