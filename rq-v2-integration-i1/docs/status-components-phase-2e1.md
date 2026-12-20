# Phase 2E1 — bounded statuses and formation (issue #95)

This phase adds five generic component adapters backed by existing combat mechanics. It does not implement the rest of the persistent-effect family or expose character import.

## Component contract

- stun: target frontEnemy or selectedEnemy, rounds 1–5, maxRank 1–3. Only present living enemies within eligible living formation ranks. Max(existing, new) rather than additive duration. No extra stun counter or immunity rule. Existing Venom Dart and three-star one-turn stun now share the same max-duration/callout helper.
- formationMove: target self, selectedAlly, frontEnemy or selectedEnemy; rank 1–3 (front to rear, living/present actors). Swap with the actor currently at chosen rank. Reject Crimson Trail locked formation and ally stun constraints. Existing formation passives can reassert a position; report no change if the requested rank does not persist after rendering.
- extendCountdown: ticks 1–4, maxRemaining 1–8. A selected tile must hold a live hostile ledger countdown, minion countdown or ordinary native enemy countdown. Reject multiple ambiguous ledger entries, objective tiles and fee tokens. Adds only up to remaining-time cap. Does not add Iris expiration refund credit or change existing extension marks.
- counterspell: placement selected/random, chosen non-gray color, fortified boolean. Uses persistent Watcher special, one allied Watcher at a time, tile-owned team utility. Existing turn recharge, lock and cancellation rules apply. Persists until matched/removed, not attached to any one hero. Enemy energy remains spent when canceled.
- trap: placement selected/random, duration 1–5 enemy ticks, maxActive 1–3 per caster across modular traps, nested effect damage (amount 1–100) or drain (non-gray color, amount 1–30). Only ordinary eligible cells; one-shot, concealed against opposing team. Enemy match triggers exact requested raw damage (standard defense applies) or capped pool depletion; no legacy Dread multipliers. Ally matching destroys the board tile normally without triggering. Expiration removes the overlay, not the tile; locks pause expiration. Like existing traps, tile-owned placed effects can survive caster absence. Unique runtime trap IDs; per-source cap does not block another caster. Existing legacy Dread trap formulas remain unchanged.

## Example effects (draft; not yet importable)

    {"component":"stun","target":"selectedEnemy","rounds":2,"maxRank":2}
    {"component":"formationMove","target":"selectedEnemy","rank":3}
    {"component":"extendCountdown","ticks":2,"maxRemaining":6}
    {"component":"counterspell","placement":"selected","color":"purple","fortified":true}
    {"component":"trap","placement":"random","duration":3,"maxActive":2,"effect":{"kind":"drain","color":"red","amount":5}}

## Adapter and lifetime

planModularStatus(effect, actorIndex, selection, random) validates a definition and checks legal target state without mutating the board. selection uses selectedAlly/selectedEnemy slot or tile object (selected placement/countdown). Random placement takes injectable RNG; the future paid coordinator must freeze the chosen location, not reroll on confirmation. applyModularStatus replans and applies the effect, returning {changed, added} (added is actual countdown extension ticks). Both are low-level functions; require living present allied caster, active non-puzzle player side. They do not manage cost, counters, selection UI, cast-level stun/equipped gating, animation, turn limits or checkpoint restoration.

New trap events integrate with existing resolveHiddenTrapMatches and tickTraps, rather than introducing a second turn scheduler. Existing Watcher lifecycle is reused. No new passive listeners, repeated effects or owner-specific Watcher behavior. A separate phase is required for portable multi-instance ward/interception, summons, countdown creation/recurring effects, networks, thresholds, refill bias and cleanup as well as movement/consumption gaps from Phase 2B.

## Verification

Run node --test tests/*.test.cjs and python tests/instant-character-schema.test.py. Tests use real status adapter, formation primitive, countdown ledger, enemyPowerActivation, trap resolution and expiration with mock combat globals. Test duration limits, no additive stuns, Crimson Trail locks/ally stun, countdown cap and no Iris reward, Watcher cancellation/lock, trap one-shot exact payoff and independent source caps, locked expiration pause, protected tiles and strict validation. No full browser encounter or checkpoint restoration verified; do not enable production import solely on these tests.
