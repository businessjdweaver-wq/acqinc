# Legacy power audit — issue #95, phase 2A

Baseline build I1.16.467. Source: character-catalog.js, combat49.html, content/three-star-roster.js. This is a static migration inventory, not a behavioral verification of every power. Runtime conditions/values are recorded where located; remaining unverified numeric curves, event ordering, animations and encounter branches require deterministic fixtures before each migration.

Classification: **C** catalog exposes some parameter data; **H** hardcoded runtime or name/type-dependent rules require extraction; **F** mechanic invariants intentionally fixed (e.g. valid target, no self-KO, ownership/cleanup). C does not mean importable. All rows have H until their specific runtime is migrated.

| Character / slot | Power / handler | Costs L1–4 | Classification | Migration audit |
|---|---|---|---|---|
| Mira 1 | Magnifying Glass / `inspect` | 5/5/5/5 | H+F | Inspect: selected trap/status disarm; ordered lock/fortification removal, strength cutoff [2,3,4,6], level-4 double removal/dampen; extract status priorities and eligibility. |
| Mira 2 | Unanswered Questions / `convert` | 7/7/7/7 | H+F | Convert: random ordinary tiles n+2 to blue; cascade; output color/count currently fixed. |
| Mira 3 | Mentor’s Promise / `heal32` | 6/6/6/6 | H+F | Heal: HP 32+8*(n-1); verify wounded selection, caps and scaling. |
| Tobin 1 | Loyal Mastiff / `spawn-attack` | 6/6/6/6 | H+F | Spawn allied Attack: count n+1; extract eligible placements, ownership, strength and color semantics. |
| Tobin 2 | Stubborn Stand / `return-shield` | 6/6/6/6 | H+F | Return shield: 2/3 player moves, gray energy return, mastery permits overwrite; preserve non-cascade return and replacement. |
| Tobin 3 | Harvest Wisdom / `single-convert` | 6/6/6/6 | H+F | Single convert: green selection, corner and level-four leaf patterns + random conversion; expose geometry, output color and selection. |
| Lark 1 | Traveling Lute / `spawn-energy` | 6/6/6/6 | H+F | Spawn Energy: n+1; expose special kind, strength and allowed tile pool. |
| Lark 2 | Rival’s Challenge / `single-remove` | 5/5/5/5 | H+F | Single remove: selected ordinary tiles up to min(n,3); preserve removal/refill and resource semantics. |
| Lark 3 | Crowd Favorite / `spawn-defense` | 6/6/6/6 | H+F | Spawn Defense: n+1; extract count/strength and ownership. |
| Sable 1 | Pin the Mechanism / `card-pattern` | 5/5/5/5 | C+H+F | Pattern lock: power-name progression single/two/line/cross; expose offsets and lock eligibility. |
| Sable 2 | Release the Catch / `card-pattern` | 4/4/4/4 | C+H+F | Unlock: name-bound repeated patterns, damage per released lock [6,8,10,12]; expose event count, pattern and conditional damage. |
| Sable 3 | Hardened Tumblers / `unlock-theft` | 0/0/0/0 | H+F | Unlock theft: Sable-name event lookup; fullest-color theft [3,5,7,10], level-4 extra-lock bonus; per-owner trigger and cap. |
| Bran 1 | Raise the Bulwark / `card-pattern` | 7/7/7/7 | C+H+F | Bulwark: name-bound creation, defense strength, fortify at rank 2+, extra fortify pick at 4; expose ordered effects and selection. |
| Bran 2 | Sharpen the Edge / `card-pattern` | 6/6/6/6 | C+H+F | Amplify: base amount from catalog; hardcoded rank increments and wide option; move to explicit curves and shape. |
| Bran 3 | Rallying Cry / `heal32` | 8/8/8/8 | H+F | Heal: same shared heal32 handler; preserve cost/color and wounded selection. |
| Nessa 1 | Quiet the Trail / `card-pattern` | 5/5/5/5 | C+H+F | Dampen: base amount catalog; rank increments/wide option hardcoded. |
| Nessa 2 | Unsnare / `card-pattern` | 5/5/5/5 | C+H+F | Unlock: name-bound repeat patterns and heal per released lock [4,5,6,8]; expose shared release count. |
| Nessa 3 | Ambush Marker / `card-pattern` | 6/6/6/6 | C+H+F | Ambush: name-bound up to four offsets, fortified Attack strength 1; expose geometry and creation. |
| Orin 1 | Deploy Turret / `card-pattern` | 6/6/6/6 | C+H+F | Create Attack: generic pattern and amount; hardcoded fallback mastery geometry. |
| Orin 2 | Overclock / `card-pattern` | 6/6/6/6 | C+H+F | Amplify: generic focused/wide progression; expose amount and geometry. |
| Orin 3 | Salvage Burst / `consume-special` | 6/6/6/6 | H+F | Consume special: selected special or minion countdown; base 12+6*n plus strength*6; mastery 4 alternative energy return; smoke/gear exceptions must be preserved. |
| Pip 1 | Scurry Up / `move-up` | 5/5/5/5 | H+F | Move up: 1–3 rows; eligibility, direction and distance hardcoded, resolve cascades. |
| Pip 2 | Sideways Swarm / `shift-row` | 6/6/6/6 | H+F | Shift row: 1–3 columns; locked tiles skipped, direction, resolve cascades. |
| Pip 3 | Granary Uprising / `friendly-rats` | 5/5/5/5 | H+F | Friendly rats: choose n+1 columns, bottom-row spawn, movement and exit damage; [0,0,2,3] advance/[12,16,20,24] finish; owner lifecycle and visuals. |
| Vex 1 | False Flag / `spawn-enemy-attack` | 5/5/5/5 | H+F | Spawn enemy Attack: enemy ownership intentionally fixed in handler, expose owner and strength/count. |
| Vex 2 | Uncanny Dodge / `uncanny-dodge` | 0/0/0/0 | H+F | Dodge: passive [15+n*10]% + 5% per enemy attack, cap 85%; condition and owner targeting. |
| Vex 3 | Feed the Chaos / `enemy-special-burst` | 6/6/6/6 | H+F | Enemy special burst: scale off total hostile strength; level-four count damage/disarm choice, exclude locks; minion countdown targets in disarm mode. |
| Alda 1 | Shield Wall / `spawn-defense` | 6/6/6/6 | H+F | Spawn Defense: n+1; shared create, configurable count/strength needed. |
| Alda 2 | Reinforced Guard / `card-pattern` | 6/6/6/6 | C+H+F | Reinforced Guard: name-bound shape, [3,3,5,6] amplification, defense-only, fortified at rank 3+. |
| Alda 3 | Shield Bash / `shield-bash` | 6/6/6/6 | H+F | Shield Bash: front hit 12+8*n plus n+1 per allied fortified tile; stun [1,1,1,2]; cap and protection interaction. |
| Iris 1 | Rewrite the Moment / `iris-rewrite` | 6/6/6/6 | H+F | Rewrite: select move in last n rounds; reverse HP/energy deltas (board unchanged); rewind history, round boundaries and owner. |
| Iris 2 | Lengthen the Hour / `iris-lengthen` | 5/5/5/5 | H+F | Lengthen: extend enemy countdown up to n, cumulative cap 4; purple energy per added tick on expiry; owner/event cleanup. |
| Iris 3 | Stop Time / `card-pattern` | 6/6/6/6 | C+H+F | Pattern lock: generic progression, countdown intent vs tile eligibility; verify allowed targets. |
| Elowen 1 | Ivory Mirage / `card-pattern` | 6/6/6/6 | C+H+F | Ivory Mirage: name-specific shape, catalog now purple (3), extra random conversion at rank 4; preserve current color despite name. |
| Elowen 2 | Turncoat / `flip-owner` | 6/6/6/6 | H+F | Turncoat: capture up to min(n,3) enemy specials; mastery 4 capture/destroy choice. |
| Elowen 3 | Prismatic Veil / `phantom-target` | 6/6/6/6 | H+F | Phantom: absorption [20,30,45,60], retaliation [0,10,20,30]; singleton state and cleanup. |
| Seren 1 | Moonlit Benediction / `twilight-heal` | 6/6/6/6 | H+F | Twilight heal: selected wounded ally, revive rank 3+; extract numbers, revive eligibility. |
| Seren 2 | Sanctuary at Dusk / `twilight-sanctuary` | 7/7/7/7 | H+F | Sanctuary: defense count n+1 and fortify at mastery 4; expose placement. |
| Seren 3 | Twilight Absolution / `twilight-absolution` | 5/5/5/5 | H+F | Absolution: ordered minion/lock/fortify/hostile-strength/black-fire handling; preserve encounters and effect priorities. |
| Morrow 1 | Mycelial Network / `mycelial-network` | 6/6/6/6 | H+F | Network: controlled spread, healing, recast +50%, cap, owner-linked removal; isolate instance and tick timings. |
| Morrow 2 | Spore of Slumber / `spore-slumber` | 6/6/6/6 | H+F | Slumber: countdown spore, unlock/lock lifecycle, delayed stun spread; timing/rank curves currently runtime. |
| Morrow 3 | Spore Bloom / `spore-bloom` | 6/6/6/6 | H+F | Bloom: on-match spore spawns Attack; expose match trigger and amount/ownership. |
| Tor 1 | Unstoppable Charge / `unstoppable-charge` | 7/7/7/7 | H+F | Charge: targeted row/path destruction, break fortification; geometry and mastery hardcoded. |
| Tor 2 | Rage Engine / `rage-engine` | 0/0/0/0 | H+F | Rage: incoming damage accumulator with threshold, generates Attack; threshold/overflow/owner cleanup. |
| Tor 3 | Immovable Object / `immovable-object` | 6/6/6/6 | H+F | Grapple: front enemy and 1–2 grip tiles; redirect [15,25,15,20]% each intact grip, singleton gate; end on stun/KO/loss. |
| Kael 1 | Arms of the Astral Self / `astral-arms` | 6/5/7/6 | H+F | Astral Arms: costs [6,5,7,6], 1/2 free swaps; normal match afterward; explicit action budget/refund. |
| Kael 2 | Astral Flurry / `astral-flurry` | 6/6/6/6 | H+F | Flurry: queued 2+2*level damage per allied match, resolves after regular match before enemy; turn scope. |
| Kael 3 | Stillness Beyond Form / `astral-stillness` | 6/6/6/6 | H+F | Stillness: damage mitigation + adjacent ordinary repositioning; protected eligibility and duration. |
| Rook 1 | Over the Line / `rook-throw` | 6/6/6/6 | C+H+F | Throw: per-rank damage arrays catalog; targeted any living rank, front weaker; no new rank rule required. |
| Rook 2 | Step Into the Blow / `rook-intercept` | 0/0/0/0 | C+H+F | Intercept: catalog reduction curve, once/enemy turn and lethal-only ally-ahead rule; formation exchange and reaction scope. |
| Rook 3 | Break Formation / `rook-shove` | 6/6/6/5 | C+H+F | Shove: catalog damage/cost, front rank next-living swap on survival; preserve order/target validation. |
| Malvek 1 | Siphon Life / `malvek-siphon` | 6/6/6/6 | C+H+F | Siphon: damage/heal arrays catalog; front and most-wounded ally targets hardcoded. |
| Malvek 2 | Faustian Bargain / `malvek-bargain` | 2/2/2/2 | C+H+F | Bargain: yellow→red, half or full debt payout, once per turn, external debt rules; expose colors and options. |
| Malvek 3 | Hellfire Covenant / `malvek-hellfire` | 10/10/10/10 | C+H+F | Hellfire: base/bonus arrays catalog; 0–3 ordinary debts, match/expiry/debt damage lifecycle. |
| Corvin 1 | Seeds of Dread / `spawn-trap` | 6/6/6/6 | H+F | Traps: mastery count/duration choice; minimum 20, allied move cap 24/enemy cap 40, match multiplier, expiry removal. |
| Corvin 2 | Vanish from Sight / `corvin-vanish` | 6/6/6/6 | H+F | Vanish: ordinary blue anchor, 50% evasion n turns, ends on either side match; owner and eligibility. |
| Corvin 3 | Echo of Terror / `corvin-echo` | 7/7/7/7 | H+F | Echo: initial front stun and yellow countdown [5,4,3,2], renew on expiry, simultaneous echoes cycle living ranks. |
| Merrix Duran 1 | Protective Wild Magic / `merrix-surge` | 7/7/7/7 | H+F | Protective Wild Magic: seven outcomes, random at levels 1–3, choose two distinct at 4; persist pending draw through cancel. |
| Merrix Duran 2 | Destructive Wild Magic / `merrix-overchannel` | 7/7/7/7 | H+F | Destructive Wild Magic: six outcomes, same draw/choice contract; preserve backlash and debt-free fireball. |
| Merrix Duran 3 | Reality Distortion / `merrix-bend` | 5/5/5/5 | H+F | Reality Distortion: seven outcomes; same draw/choice contract, target and cascade handling varies by outcome. |
| Aster 1 | Divine Smite / `aster-smite` | 7/7/7/7 | C+H+F | Smite: catalog damage, front-only defense bypass hardcoded. |
| Aster 2 | Aura of the Sentinel / `aster-aura` | 7/7/7/7 | C+H+F | Aura: chance/duration catalog, yellow anchor and blue refill hardcoded; recast refresh and cleanup. |
| Aster 3 | Vigilant Counterspell / `aster-watcher` | 9/8/7/6 | C+H+F | Watcher: catalog costs, persistent blue watcher counters first enemy activation/turn; match/destroy/fortify, KO cleanup. |
| Vega 1 | Dragon Constellation / `vega-dragon` | 8/8/7/7 | C+H+F | Dragon: catalog pattern/count/weakening, seven Energy stars, surviving-node scaling; owner and target selection. |
| Vega 2 | Chalice Constellation / `vega-chalice` | 7/7/6/6 | C+H+F | Chalice: catalog pattern/heal, same surviving-star scaling and tick/cleanup. |
| Vega 3 | Archer Constellation / `vega-archer` | 7/7/6/6 | C+H+F | Archer: catalog pattern/damage, chosen enemy held across ticks; target KO cleanup. |
| Rusk 1 | Marsh Guide / `rusk-guide` | 6/6/5/5 | C+H+F | Guide: cost/distance catalog, two unlocked tiles and cascade, no regular move; expose geometry/eligibility. |
| Rusk 2 | Chowmp!!! / `rusk-chowmp` | 8/8/7/7 | C+H+F | Chowmp: catalog count/damage/bonus, green-only consume, random pool and front-target fixed. |
| Rusk 3 | Venom Dart / `rusk-venom` | 7/7/6/6 | C+H+F | Venom: catalog targeting ranks/duration/cost; no combat in puzzles. |
| Kestrel 1 | Energy Thief / `kestrel-thief` | 8/8/7/7 | C+H+F | Thief: catalog cost/count/amount, runtime chooses fullest nonempty pools, transfers same colors; preserve actual runtime rather than unused catalog colors. |
| Kestrel 2 | Psychic Blade / `kestrel-blade` | 9/9/8/8 | C+H+F | Blade: catalog damage/chance/cost, all enemies, mastery targeting of three-tile horizontal noncascade slash. |
| Kestrel 3 | Fleet Foot / `kestrel-fleet` | 0/0/0/0 | C+H+F | Fleet: catalog threshold/strength, rear rank, up to five temporary Attack tiles; ownership, KO and threshold cleanup. |
| Grimm 1 | Crimson Trail / `grimm-trail` | 7/7/7/6 | C+H+F | Trail: catalog duration/base bonus/energy bonus/cap, front hold, red-energy scaling; anchor lifecycle. |
| Grimm 2 | Extraction / `grimm-extraction` | 6/6/6/5 | C+H+F | Extraction: catalog cost/sacrifice/heal, other living allies, cannot self-KO; separate HP debit and target rules. |
| Grimm 3 | Bleed Out / `grimm-bleed` | 7/7/7/6 | C+H+F | Bleed: catalog damage/conversion/radius/fallbackStrength, lock hostile anchor, immediate/allied turn tick, red output and fallback hostile Attack. |
| Hester 1 | Woven Life / `hester-woven` | 8/8/8/7 | C+H+F | Woven: catalog duration/reduction, shared damage after mitigation; anchor, eligible allies and rounding. |
| Hester 2 | Leafspeech / `hester-leaf` | 7/7/7/6 | C+H+F | Leaf: catalog range/percent/cap, green vertical conversion, special/locked/fortified allowed, no full row/column clears. |
| Hester 3 | Withering Blight / `hester-blight` | 7/7/7/6 | C+H+F | Blight: catalog percent/damage/pools/caps, fullest enemy energy removal and front damage per removed point. |

## Wild Magic outcomes (20)

All are H+F: authored pool and outcome dispatch remain hardcoded; extract outcome components and preserve the no-reroll pending choice.

### merrix-surge

- **Damage Resistance** (`vex-dodge`)
- **Healing Unicorn** (`unicorn`)
- **Flumphs** (`flumphs`)
- **Fog Cloud** (`fog`)
- **Mass Invisibility** (`invisibility`)
- **Reincarnation** (`reincarnate`)
- **Sorcery Restoration** (`restore`)

### merrix-bend

- **Extra Action** (`extra`)
- **Sheep Charge** (`sheep`)
- **Potted Plants** (`plant-stun`)
- **Modron March** (`plant-tiles`)
- **Teleport** (`teleport`)
- **Tidal Weave** (`cascade`)
- **Confusion** (`confusion`)

### merrix-overchannel

- **Magic Missile** (`missile`)
- **Fireball** (`fireball`)
- **Necrotic Eruption** (`necrotic`)
- **Lightning Strike** (`lightning`)
- **Butterflies and Flowers** (`butterflies`)
- **Grease** (`grease`)

### Outcome migration notes

Resistance: Vex formula + 3-round anchor; Unicorn: party heal scaled [1,1.25,1.5,1.75]; Flumphs: Morrow spread/recast +50%; Fog: phantom absorption [20,30,45,60], no retaliation; Invisibility: group evasion; Reincarnation: revive at 1 HP or arm one rescue; Restoration: red/blue/purple refill caps [3,5,8,10].
Extra Action: Kael swaps; Sheep: Tor charge; Potted Plants: Corvin echo timing and stun; Modron March: pattern conversion (ivory), extra random targets; Teleport: state-preserving reshuffle; Tidal Weave: n+2 blue tiles and cascade; Confusion: redirect next matched damage/cascades to another enemy or self.
Missile: 35 damage chosen living enemy; Fireball: [8,12,16,20] all-enemy damage and 75% rounded-up self-backlash, no debt; Necrotic: [12,18,24,30] frontline hit + [8,12,16,20] wounded healing; Lightning: row removal, locks/fortification preserved or stripped; Butterflies: Pip movement/exit curves; Grease: Nessa-style fortified Attack pattern.

## Verification gates before migration

- Run the baseline test: 78 definitions, 312 cost/passive entries, pattern progression and 20 outcome IDs. This baseline is executable but does not simulate damage or board behavior.
- For each migrated power, capture deterministic 4-mastery scenarios: legal target, invalid target, cancel before commit, exact payer/color/cost, duplicate use, KO/stun, enemy-vs-allied ownership, objective immunity, cascade rules, resource/damage/heal totals, and checkpoint/reload where relevant.
- For persistent/reactive powers: verify expiration, recast, triggered vs manual energy, owner loss, two independent instances, event recursion guard, match/destruction and victory/defeat cleanup.
- Wild Magic: force each outcome at each mastery; verify choice is distinct and cancellation cannot reroll. Do not substitute a random smoke test.
- Where runtime and description differ, capture actual behavior first and obtain approval before changing it. Preserve character names, artwork, power IDs and adventure tier behavior.
- Runtime/browser regression cases remain open; do not mark #95 complete based on this inventory.
