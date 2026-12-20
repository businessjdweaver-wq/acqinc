# Phase 2E2 — tile-anchored persistent components (issue #95)

Eight bounded adapters for independent three-star active powers. The current character importer is not wired to these definitions.

| Component | Parameters beyond placement and duration | Behavior |
|---|---|---|
| mitigate | target self/selectedAlly; amount 1–100; hits 1–3; singleOnly boolean | First eligible ward absorbs up to amount and consumes one hit. |
| intercept | amount 0–100 | Selected ally must not be caster. First eligible interception redirects one single-target hit to its owner and reduces damage. |
| evasion | target self/selectedAlly | Redirects one single-target hit to a different eligible visible ally; remains if no replacement. |
| summon | hp 1–300; retaliate 0–100 | First eligible phantom absorbs as much damage as its remaining HP allows; retaliates once when it absorbs damage. This is a barrier, not an autonomous creature. |
| shareDamage | reduction 0–50 percent | Reduces post-mitigation hit and distributes remainder over conscious allies via existing Woven Life split rule. |
| countdown | timing expiry/eachTurn; reward | One damage or healing reward on expiry or each enemy tick. |
| tileNetwork | count 2–5; reward | Once per enemy tick, reward scaled down by floor(amount × surviving unlocked anchors / original count). No additional energy tile strength. |
| refillBias | color red/yellow/blue/purple/green/ivory; chance 1–50 percent | Chance to replace the default refill color; existing Aura of the Sentinel has priority. |

All use selected or random ordinary tiles and 1–5 enemy ticks. Reward objects have kind damage or heal, amount 1–100, and target frontEnemy/allEnemies (damage) or self/mostWoundedAlly/allLivingAllies (heal). Damage uses ordinary damage resolution; healing uses existing healHero. All parameters are explicit at each mastery.

## Adapter, ownership and cleanup

planModularPersistent and applyModularPersistent accept an effect, actor index, selection and optional RNG. Selection uses tile (single anchor), tiles (network), selectedAlly (target), as applicable. Selection must be exact and distinct. Random placement chooses without replacement. Require active, living, present three-star player caster, non-store, non-puzzle, nonterminal combat. The future paid coordinator must freeze selection and RNG rather than replan after confirmation. No selection UI or cost handling is implemented here.

One active instance of each component per caster (another caster can place their own); each cast has a unique runtime ID shared by its network anchors. Matching/removing an anchor destroys its effect. Locked anchors neither tick nor activate; individual network anchors may expire at different times after unlocking. Defeated or absent source/selected target removes affected overlays; encounter completion clears all modular overlays. Existing legacy identifiers/handlers are unchanged. Legacy effects retain priority; when more than one modular instance is eligible, the first eligible board tile activates, not all copies. Single-target redirection happens before ward and phantom absorption. Direct fixed damage bypasses these modular incoming mitigations. Share damage uses the existing conscious-allies split implementation; legacy Woven Life takes precedence.

## Verification and boundary

Run node --test tests/*.test.cjs and python tests/instant-character-schema.test.py. Persistent tests use actual extracted combat adapters, incoming resolver, countdown scheduler, shared-damage branch and refill function with controlled combat globals. Test independent ownership, hit/HP consumption, selected targets, locks, fixed damage, loss of anchors, one reward per network per tick, legacy aura priority, terminal cleanup helper and strict bounds. No browser encounter or checkpoint restoration verified. This is not a production importer or a migration of the existing twenty three-star heroes. Advanced passive triggers, conditional effects, debts, sacrifices, movement/consumption, rewind and random choice remain reserved. Phase 2F must connect validated definitions to atomic paid activation and import.
