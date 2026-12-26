# Modular combat power contract — draft 1 (issue #95)
 
Phase 2A establishes an explicit design boundary, not a new runtime or production importer. The schema-defined board, direct-impact, resource, status and persistent components have tested adapters. 13 additional families are reserved for later specification. Existing legacy handlers are precedents, not evidence of support for this contract.

- [Machine-readable registry](power-components.json): component names, bounded parameters, precedent, migration phase, constraints, implementation status.
- [JSON schema](../schemas/instant-character.schema.json): strict draft 2020-12 design contract; reject unknown keys and operations.
- [Example](../examples/instant-characters/rune-test.draft.json): three test-only geometric powers, four explicit mastery levels. The three-star sandbox now has a separate local draft importer. See [generator guide](instant-character-generator.md) and [compound smoke test](../examples/instant-characters/modular-smoke.draft.json).
- [Legacy audit](legacy-power-audit.md): 78 legacy entries and 20 Wild Magic outcomes.
- [Baseline test](../tests/legacy-power-baseline.test.cjs): catalog, effective costs, passive flags, pattern progression and Wild Magic tables.

## Design rules

One definition has three powers and each power contains exactly four mastery records. Each mastery explicitly declares cost and ordered effects; values are not implicitly multiplied by mastery. Character-level damage/HP scaling policy is a separate runtime concern; retain existing legacy balance. Each power retains active casting; mastery records may also include the optional criticalGuard passive described below. Other passive triggers, additional persistent lifecycles, compound choices and event result references are reserved until their migration phases; do not generate unsupported objects.

Pattern coordinates are relative offsets around chosen or random origins. Runtime must clip board edges, deduplicate overlapping affected cells, enforce objective protection and validate targets before spending energy. Selection, filters and resolution are explicit. Scope effects to a source character, power slot, cast and unique runtime instance. Never use display names for logic. No new combat-engine behavior is implied by schema validation. Do not design any effect with side-effectful arbitrary code.

Distinct power IDs and colors, valid references, selected-center count, legal filters, energy conversion colors, condition compatibility, and same-turn trigger bounds require semantic validation beyond the structural schema. No incomplete or unsupported power may be accepted by the eventual runtime. Preview, validate and commit as a single paid operation with explicit cancellation semantics; resolve effects in order and report meaningful no-op/counter states. Do not silently skip unknown components.

## Match-safe color seeding (sandbox I1.16.477)

`seedColor` accepts a non-gray color and count (1–16). It automatically searches ordinary, unlocked, unfortified and unprotected tiles across the board. Each potential color change is evaluated on a cumulative projected board with the real combat match scanner, including wilds. It prefers near-matches, uses stable board order for ties, and stops when no additional safe position exists; it does not guarantee an optimal set or a legal future swap. No match processing, resource awards, damage or refills occur. A board that already has unresolved matches fails closed, and a cast with no safe positions spends no energy. The paid coordinator rechecks planned tile identities before payment and resolution.

Yarrow's Perfect Harmony uses this component at all four mastery levels. This is a reusable sandbox-only extension, not a change to legacy color transforms.

## Next gates
1. 2B: nine geometric board components and seven data-driven legacy mastery profiles are implemented and characterized. See [board adapter](board-components-phase-2b.md). Paid casting, shared selection and importer wiring remain pending.
2. 2C: four direct-impact adapters and three legacy healing data profiles are implemented; see [direct impact adapter](impact-components-phase-2c.md).
3. 2D: five resource adapters and the Hardened Tumblers mastery profile are implemented; see [resource adapter](resource-components-phase-2d.md).
4. 2E1: five status and formation adapters implemented, see [status adapter](status-components-phase-2e1.md).
5. 2E2: eight tile-anchored persistent adapters implemented; see [persistent adapter](persistent-components-phase-2e2.md). Additional passive triggers, sacrifices, debts, movement and conditional logic remain reserved, except the optional criticalGuard mastery profile described below.
6. 2F1: runtime semantic validation and paid combat activation bridge implemented; see [activation coordinator](activation-phase-2f1.md). Imported templates are not yet exposed.
7. 2F2: local JSON import and picker integration implemented; see [generator guide](instant-character-generator.md). Browser smoke test and production roster adoption remain pending.

## Verification
Run `node --test rq-v2-integration-i1/tests/legacy-power-baseline.test.cjs`.
Run `python rq-v2-integration-i1/tests/instant-character-schema.test.py` (requires Python jsonschema).
Neither test exercises the browser or proves complete combat equivalence.

## Tile interaction extensions (sandbox I1.16.478)

- `unlockTiles.energyReward` is optional: specify `color` (non-gray) and `perTile` (1–5). Pay only for successful unlocks, through normal resource generation; no reward for unchanged, protected or merely fortified tiles.
- `lockSelectedTiles` accepts `count` (1–8), picks distinct eligible ordinary tiles and clips to available candidates. Both lock components accept optional `lockStyle` (`default`, `stone`, `chains`, or `stasis`); it defaults to `default` and selects the visual treatment. Locks pause tile effects and countdowns, exclude fortified targets, and break on the first hit. Cancel before payment; no timer. A compound cast can still resolve its other effects when no locks are possible; a standalone empty lock cast is unavailable.
- `summon` optionally accepts `appearance: "construct"` (otherwise phantom) and `fortified: true`. One destruction hit removes fortification; the bond ends normally on expiry, depleted HP or caster knockout, clearing the added armor.

Hale and Vesper use these extensions in the shared three-star sandbox only. Modular board changes, tile-anchored status and persistent placement receive operation-specific pre-effect animation; a sandbox-only paint fallback covers direct legacy tile visual-state mutations. Existing match, line, pattern and volley effects remain in place. Legacy visual coverage is not exhaustively browser-certified.

## Reduced formation extensions (sandbox I1.16.483)

- `rearDamage`: exactly three explicit `amounts` (rank 1, 2, 3) and `bypassDefense`. Targets only the rearmost living enemy; fewer living enemies use their current compacted rank, not the original slot.
- `formationMove.fallbackStunRounds`: optional integer 1–5, enemy targets only. If no legal swap is available for the target mode, stun the intended enemy instead. A valid swap takes precedence; no fallback on cancellation, stale targets, or when the target already has sufficient stun. Existing formation locks remain intact.

Undertow and Mind Lance use these sandbox extensions. Production roster unchanged; browser verification pending.

## Heal and trap extensions (sandbox I1.16.486)

- `heal.retribution` optionally specifies `target: "selectedEnemy"`, `percent` (1–100), and `bypassDefense`. Damage is rounded down from actual HP restored, never potential healing; a full-health self-heal cannot be cast. Target selection and revalidation occur before payment.
- `trap.count` optionally specifies 1–3 distinct placements per cast, no more than `maxActive`. Clip to free caster slots and ordinary candidate tiles. `effect.kind: "damageAndDrain"` accepts `damage` (1–100) and `drain` (1–30); on an enemy match, drain the fullest non-gray pool (ties by color ID) and deal damage independently of energy available. Existing one-shot, expiration and allied-match rules remain.

## Dual active/passive powers (sandbox I1.16.490)

A mastery may include one optional `passives` entry alongside its paid `effects`: `{"component":"criticalGuard","thresholdPercent":25,"amount":10}`. An equipped, conscious, present caster reduces non-fixed enemy hits to any living ally (including self) strictly below the configured percent of max HP before that hit. The largest eligible reduction applies once; it cannot exceed incoming damage. No energy is spent and no active targeting is needed. The paid effects retain their original prerequisites.

Use `filter.special:"attackOrDefense"` for one pattern that affects both types without including Energy. For strength-only `dampenSpecials`, optional `includeLinked:true` includes ordinary linked Attack/Defense tiles while preserving their links, ownership, and fortification. Other protected objectives, countdowns and persistent anchors remain excluded.

## Targeted board and resource extensions (sandbox I1.16.502)

- `destroyTiles.includeEnemyInvisibility`: optional hostile invisibility anchor destruction, with normal locking and fortification protection. Removing the anchor dispels its invisibility; unrelated persistent and objective markers remain excluded.
- `lockTiles.includeLinked`: optional linked Attack/Defense targets, preserving ownership and linkage.
- `flipSpecials.includeLinked`: optional capture of eligible enemy-linked Attack/Defense tiles by the player. Captured tiles retain their color and strength; the former enemy link is cleared. Without the option, linked tiles remain excluded.
- `resourceDrain.minPerPool`: optional positive integer (1–30) for percentage drains only, limited by available non-gray energy and the existing total cap. `reward.baseAmount` is optional for drain healing; it is added to the actual-drain reward within the existing heal cap, and still requires a wounded living target when no resource is available.

## Anchored transformation (I1.16.504)

`transformation` takes `placement` (selected/random), `duration` (1–5), `color` (non-gray), `damagePercent` (1–100), `scalePercent` (50–200). It requires an eligible ordinary tile of the chosen color. The living caster's match contribution and sprite size are modified only while its anchor is live and unlocked. Lock suppresses the form and pauses the anchor; removal, expiry or knockout ends it. A mastery may specify `transformedPower: {name,cost,effects}` as its alternate while transformed; mutually exclusive with `airborneEffects`. No reactivation while its anchor remains. `lockTiles` and `destroyTiles` can opt into hostile countdowns with `includeEnemyCountdown`; enemy ledger countdowns start fortified and must lose that protection before locking. `destroyTiles.includeLinked` permits linked Attack/Defense targets; protection rules remain.


## Expanding black tentacles (sandbox I1.16.512)

`deepTentacles` accepts count (1–8), maxRows (1–5), damagePerTile (1–5). Create exactly count eligible bottom-row cell overlays, center-out; if insufficient, cancel without spending. Each enemy round, deal fixed crushing damage to the frontline, then grow each unbroken column one cell upward. Matching or destroying a segment permanently stops that column's growth; other segments persist. Cell overlays follow the board coordinate, not falling tile objects. Hostile Attack, Defense and countdown tiles are locked on contact even through fortification (armor intact); unrelated protected effects are excluded. A recast replaces the caster's field; knockout or combat reset clears it and only locks created by that field. Ossa's masteries cost 8/8/7/7 red, five columns, 2/3/4/5 rows and one damage per segment. No old drain or countdown extension remains.

### Ossa sustained restraint and energy contact (I1.16.513)

Undertow retains its existing swap/fallback and costs 2 ivory per additional round to hold the destination rank. Recast replaces the caster’s hold; KO or insufficient energy releases it. If fewer ranks remain, hold the deepest available rank. Tentacles consume energy/energy5 markers for exactly one corresponding energy each without destroying or recoloring the tile, including on placement, growth and coordinate transfer.
