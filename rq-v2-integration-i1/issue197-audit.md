# RQV2 issue 197 — special-tile creation audit

Reviewed against `44a5213`. The live occupancy registry is in `ordinary-tile.js`. Use its unary wrapper for array callbacks because the second argument to the predicate is the color limit. Apply power-specific color, row, range, team and count restrictions in addition to occupancy. Recheck the live tile after any delay.

## External modules

| Path | Finding and disposition |
| --- | --- |
| `grimm-corvin-enemies.js` | Crimson Trail, Vanish and Echo shared a partial exclusion list. They now use the registry with their original six-color limit, including adjacent conversions for Bleed Out. Check the current board and target again before writing. Seeds of Dread checks both occupancy and its combat predicate for each trap. |
| `patron-debt.js` | The module allowed multiple other effects beneath debt even when callers filtered them. Direct attachment, availability and invocation now share occupancy. Invocation draws without replacement up to capacity and fails on zero assignments. Fortification is part of one debt. |
| `monster-hunt.js` | Enemy Fleet Foot receives the combat predicate and rechecks each placement. Cleanup removes the attack only while its type, side and linked owner still match. Marsh Guide swaps and Chowmp destroys tiles. Neither creates a special. |
| `enemy-powers.js`, `monster-cleric-illusionist.js` | Generic creation and Sanctuary at Dusk use combat callbacks for eligibility and writes. Sanctuary rebuilds its candidate pool. Turncoat captures an existing hostile special. Absolution clears effects. |
| `monster-tor-vex.js`, `monster-merrix.js`, `canonical-rank-one-enemy-powers.js` | False Flag, charge, Wild Magic outcome previews and commits, and rank-one handlers delegate board work to combat. Rage Engine computes a burst count. Immovable Object intentionally improves defense. |
| `ashen-captain.js`, `minion-waves.js`, `adventure-path.js` | Ignite rechecks the combat predicate before each placement. Barricade delegates defense placement and Reinforce targets existing defenses. Wave definitions, scoring and adventure progression leave countdowns, fire and puzzle board writes to combat. |
| `card-mechanics.js`, `tile-manipulation.js`, `grimm-hester.js` | Card definitions and pattern callbacks leave placement to the caller. Board movement, strength, lock, fortification and destruction operate on existing tiles. Leafspeech can strip a hostile special during green conversion, retaining independent locks and fortification. |

## Combat integration points and exceptions

- Reviewed both teams' Fleet Foot, Rage Engine, generic spawn and create, manual and automatic pattern targets, passive preview and replenishment, Watcher, Sanctuary, Vega, Aster, Grimm, Hester, Corvin, Malvek, Merrix, spores, networks and friendly rats. Also reviewed enemy copies, sandbox setup, minion countdowns, Ashen defenses, smoke, fires and adventure objectives.
- Bleed Out intentionally marks a hostile effect. Its lock can be removed separately by unlock actions. In particular, enemy Fleet Foot can lose its underlying attack during cleanup while the Bleed Out marker survives until validation. Check the marker independently of lock, special, and owner truthiness. Index zero is a real owner. The original player's exact action sequence is unknown.
- For E3 checkpoints, the original list included Bleed Out and locks but omitted debt, countdowns and several enemy and network markers. Snapshot and restore now preserve both zero-valued ownership and layered state.
- Keep explicit consumption, capture, conversion, amplification, weakening, lock, unlock and fortify rules separate from fresh placement. Mycelial Network may absorb smoke. Higher-rank Stubborn Stand can replace designated targets. A matched manuscript can intentionally transform into a wild gem. These are local exceptions only.
- A compound effect such as a constellation and its Energy special, a return shield and its Defense, or a reinforced debt occupies one tile. Eligibility is checked before creating the compound effect. Expiry must leave any unrelated layer intact.

The external regression suite is `node tests/external-special-tiles.test.js`. It exercises stale enemy targets, intentional Bleed Out layering, partial and full debt placement, and enemy passive cleanup and replenishment.

## Verification notes

The combat wrapper adds board-position checks for Alchemist Fire. Hero and enemy networks may absorb smoke only if the cell has no other effect. Lumber fire retains its rat displacement rule. Ashen mobile fire can still consume Attack. Conditions on a matched manuscript permit the explicit wild conversion. Enemy special targeting for capture and amplification uses its own target rules.

Run `node --test --test-isolation=none tests/ordinary-tile.test.js tests/external-special-tiles.test.js`. For the sandbox regression, put Grimm first and Kestrel last. Fill the board with protected effects except for a test tile. With Fleet Foot charged, test an unlocked Bleed Out marker left after the underlying effect disappears. Replenishment must wait for marker cleanup. Save and restore a second tile with an active lock, an enemy Attack and Grimm owner 0. Both layers must survive.
