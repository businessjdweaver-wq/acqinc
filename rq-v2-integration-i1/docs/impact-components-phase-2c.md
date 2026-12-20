# Phase 2C — Direct impact components (issue #95)

This is the direct-damage and healing phase agreed after 2B. The earlier draft registry also reserved persistent mechanics for 2C; those families are still reserved, not implicitly implemented by this work.

## Implemented component IDs

- damage: target frontEnemy, selectedEnemy, rankEnemy (requires rank 1–3), or allEnemies. Explicit amount (1–1000) and bypassDefense boolean. Uses existing damageEnemy; front uses the existing null-index interception path and single-target semantics, while allEnemies is area. Bypass skips the enemy Defense tile contribution only: it does not bypass all mitigation or strike/smoke modifiers.
- rankedDamage: ordered array of 1–3 amounts, each 1–1000 (front to rear), plus bypassDefense. Useful for front-heavy splash or rear-heavy sweeping attacks. Area semantics; a lineup snapshot prevents repeated targeting as ranks change mid-resolution.
- heal: self, selectedAlly, mostWoundedAlly, mostWoundedAllies (requires count 1–3), or allLivingAllies. Explicit amount 1–1000 per recipient. Uses healHero with max-HP cap; most-wounded is lowest HP fraction with stable party slot tie-break. Existing living-ally healing includes away allies; no resurrection.
- revive: selectedAlly or firstFallenAlly, explicit HP amount 1–1000 capped by maximum. Only unconscious targets. Does not automatically change conditions, formation, away state or resources.

Mastery values are declared in each JSON level; no hidden scaling is applied by the new adapter. New characters can eventually combine these with 2B board effects, but ordered multi-effect paid casting and runtime import are not implemented yet.

## Example effect definitions (draft, not import-enabled)

    {"component":"rankedDamage","amounts":[12,24,36],"bypassDefense":false}
    {"component":"damage","target":"rankEnemy","rank":2,"amount":30,"bypassDefense":true}
    {"component":"heal","target":"mostWoundedAllies","count":2,"amount":22}
    {"component":"revive","target":"firstFallenAlly","amount":25}

## Low-level combat interface

planModularImpact(effect, actorIndex, selection) validates the effect and returns eligible targets without spending energy or modifying characters. selection accepts selectedEnemy or selectedAlly slot when required. Invalid or unavailable selection returns no plan. The actor must be living and present, and the encounter must be active non-puzzle player side.

applyModularImpact(effect, actorIndex, selection) uses an identity-checked target snapshot to apply a single effect via existing functions. Stops on encounter end, caster loss, side change, and avoids targeting replacement enemies after a wave change. Returns applied (legal damage attempts or successful heals/revivals), healed (total actual HP gained by healing), revived (count). applied is not actual HP damage: evasion, defense, interception and other mechanics can redirect or negate the hit.

A future paid activation coordinator must resolve UI selections, check stun/equipped status, revalidate actor and resource cost, handle counterspells, cancellation, animation, and serialize effect sequences. Do not invoke the adapter as a standalone player action until integrated.

## Legacy mastery extracted

Mentor’s Promise: 32/40/48/56 HP.
Rallying Cry: same base plus 2/3/4/5 per fortified tile, capped at ten tiles.
Moonlit Benediction: 24/36/44/56 HP, first fallen ally priority at mastery 3/4, revived HP 20/35. Preserves existing targeting, refund behavior and legacy healing helper.
No three-star roster changes or balance changes.

## Deferred

Actual-damage-based life drain or other computed outputs, HP sacrifice, variable-based damage, damage interception/redistribution, stuns, persistent and resource effects remain reserved or planned. This phase does not certify the JSON importer or paid cast path.

## Tests

Run node --test tests/*.test.cjs and python tests/instant-character-schema.test.py from the project directory. New VM tests execute actual damageEnemy and healHero with controlled combat globals, including defense and smoke, rank order, selected/front/area options, wave replacement, healing caps, revival, invalid targets and legacy mastery values. No full browser encounter replay or production deployment.
