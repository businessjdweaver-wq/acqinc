# Phase 2D — resource manipulation (issue #95)

The five components below use the same combat pools and effect primitives as legacy powers. No importer or new paid player action is enabled.

## Components and bounds

For generateEnergy, transferEnergy, resourceDrain and resourceImpact, define selection (specified, fullest, emptiest), colors (unique list of 1–6 names), and poolCount (1–6, no more than colors.length).
- specified uses the order declared in colors; fullness ranking uses the original pool values and lower numeric color ID breaks ties.
- Only red, yellow, blue, purple, green and ivory are allowed. Gray support energy (ID 5) is intentionally excluded from new character definitions. Legacy Kestrel and Sable ranking still includes gray, preserving approved behavior.
- Empty source pools are skipped for theft, drain and snapshot payoffs; zero pools can be selected for generation. Percentage drains also skip pools whose rounded-down removal would be zero.

| Component | Other fields | Semantics |
|---|---|---|
| generateEnergy | perPool (1–30) | Generate in each selected allied pool via charge, subject to existing suppression. |
| transferEnergy | perPool (1–30) | Transfer at most the available enemy energy to the matching allied colors. Exact conservation, suppression does not reduce stolen energy. |
| convertEnergy | fromColor, toColor, spend and gain (1–30 each) | Additional full debit required; distinct colors. Generated gain follows suppression. Insufficient source or zero post-suppression gain does nothing. |
| resourceDrain | mode fixed/percent, amount (1–30 fixed or 1–100 percent), cap (1–180), optional reward | Destroy enemy resources, floor percentages per pool and limit total removal. Reward scales from actual removed points. |
| resourceImpact | poolOwner ally/enemy, reward | Read selected pool quantities without spending them. Reward is computed from snapshot total. |

Reward: kind damage or heal, target appropriate for the existing impact adapter, perPoint (1–30), cap (1–1000). Damage additionally requires bypassDefense. Damage targets: frontEnemy, selectedEnemy, allEnemies. Heal targets: self, selectedAlly, mostWoundedAlly, allLivingAllies. A resource drain with reward must have an eligible impact target before any debit. Both reward components preserve standard impact mitigation, not Hester's character-specific fixed damage. No arbitrary formulas, triggers or target selection in the effect definition.

Examples (draft, not import-enabled):

    {"component":"generateEnergy","selection":"emptiest","colors":["red","yellow","blue"],"poolCount":2,"perPool":4}
    {"component":"convertEnergy","fromColor":"yellow","toColor":"red","spend":4,"gain":6}
    {"component":"transferEnergy","selection":"fullest","colors":["blue","green","purple"],"poolCount":2,"perPool":3}
    {"component":"resourceDrain","selection":"fullest","colors":["red","yellow","blue"],"poolCount":2,"mode":"percent","amount":50,"cap":8,"reward":{"kind":"damage","target":"frontEnemy","perPoint":4,"cap":32,"bypassDefense":false}}
    {"component":"resourceImpact","selection":"specified","colors":["green"],"poolCount":1,"poolOwner":"ally","reward":{"kind":"heal","target":"mostWoundedAlly","perPoint":2,"cap":24}}

## Combat interface

planModularResource(effect, actorIndex, selection) validates the component and computes a no-mutation plan or null if no legal result exists. selection is the same selectedAlly/selectedEnemy mapping used by planModularImpact.
applyModularResource(effect, actorIndex, selection) replans synchronously, applies debits and credits then delegates any reward to the existing impact adapter. Returns spent, removed, gained, points and impact. Gains reflect actual post-suppression charge values or conserved transfers. points is actual enemy removal, or the read-only snapshot total for resourceImpact. Actor must be present, encounter active and non-puzzle, side player. Resource pools are shared intentionally.

Costs, counterspells, stun gating, animation for new theft, once-per-turn limits and UI targeting must be resolved by the forthcoming paid activation layer. Avoid profitable repeated conversions and resource-generation loops when designing the paid coordinator. No passive hooks or recursive event composition are added here. Existing debt, HP sacrifice, threshold passives and refill-bias effects remain separately reserved.

## Legacy preservation

Hardened Tumblers explicitly declares per-lock theft 3/5/7/10 and additional-lock bonuses 0/0/0/2. Its existing event listener, owner lookup, animation and eligibility remain unchanged. Kestrel Energy Thief and Hardened Tumblers share the deterministic pool sorting helper while retaining their legacy gray eligibility and animation behavior. No planned or existing roster records are redesigned.

## Validation

Run node --test tests/*.test.cjs and python tests/instant-character-schema.test.py. Resource tests execute the actual charge and resource adapters in VM with mock DOM and controlled impact callbacks, plus the real Sable listener and actual healHero. Check resource conservation, caps, tie ordering, empty pools, suppression, invalid selection/targets, no-op conversion, refund boundaries and gray exclusion. Full interactive encounter regression and JSON authoring import remain pending.
