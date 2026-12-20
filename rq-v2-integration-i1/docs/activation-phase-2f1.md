# Phase 2F1 — validated paid casting (issue #95)

Build I1.16.473. This is the first part of the activation/import gate. It adds a browser/Node runtime definition validator and a combat bridge for the `modular-three-star` template type. No importer produces this type yet, and no existing hero is changed. Sandbox-only, three-star-only; production/adventure persistence is not enabled.

## Contract
- `RQModularCast.validateCharacter(record)` checks exact draft-v1 character, power and mastery keys, three unique power IDs and colors, four explicit mastery levels per power, one to four ordered effects, integer costs, and all 31 supported component validators. Selected patterns have exactly one selected center. Display labels reject markup/control characters. Sprite-key syntax is checked here; actual approved asset existence and collision checks belong to the importer.
- `RQModularCast.validateLevel(level)` checks the active mastery and reports component errors with effect ordinal. Unsupported/reserved components do not enter activation. Explicit mastery values are not implicitly scaled a second time.
- Existing legacy tuple paths are unchanged. Future templates use `[name,colorIndex,firstCost,description,"modular-three-star",{costs,modularLevels}]` with validated data; no generated JavaScript.
- Existing selection UI is reused for enemies, allies, pattern centers, countdowns and tile anchors. Selections are gathered per effect, not globally reused. Random rolls use a per-effect replayable seed; rechecks compare plan identities as well as semantic fingerprints.

## Payment and sequencing
1. Acquire cast lock; require living present, equipped, unstunned three-star sandbox caster, active player combat, sufficient energy, no pending target action.
2. Validate entire mastery. Gather every required selection; preflight each action against the current board and projected post-payment energy.
3. Recheck all plans before charging. Cancellation, unavailable targets, stale plans and validation errors result in zero energy spent and zero applied effects.
4. Deduct the activation cost exactly once through the existing enemy counterspell path. A countered cast is paid and resolves no effects.
5. Apply effects in definition order. Recheck each immediately before resolution. If an earlier effect removes its target, changes its resource calculation or invalidates its original random plan, the later effect is reported blocked rather than silently retargeted. No post-payment refund or rollback of already completed effects.

This is deliberately a conservative independent-effects contract, not a transactional simulation of every possible cascade. Dependent combinations that need an earlier effect to create a previously nonexistent target or resource are not guaranteed to be castable. No result-reference or condition language is implemented. Use disjoint or independently valid effects for now. Exact affected targets remain subject to existing mitigation, defense, turn mechanics and counterspells. No universal promise that every paid cast changes HP or the board.

## Verification
- Node tests cover the registry, malformed input, RNG replay, identity checks, cancellation, preflight failure, counterspell payment, one-time charge, async reentrancy, paid partial resolution and actual direct-impact/resource adapter bridge using controlled combat globals. All existing suites must pass.
- Offline draft schema tests remain valid. Browser and checkpoint restoration have not been verified.
- Next (2F2): validate and stage imported definitions against approved sprites and unique character IDs, surface actionable errors, use the runtime template adapter and existing three-star sandbox party picker, create a smoke-test JSON character and clear generator instructions. Only after end-to-end testing should the roster be redesigned or adventure progression enabled.
