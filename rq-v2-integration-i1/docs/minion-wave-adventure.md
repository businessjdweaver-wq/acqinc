# The Fractured Front — two-star minion-wave adventure

Status: **sandbox-only playable path**, not connected to server admissions, tickets, awards or production Adventure Path persistence.

The two-star sandbox encounter selector provides six nodes in branching narrative order. All five minions from each faction participate in **two consecutive waves of three then two**. The current combat renderer supports three combatants; displaying five simultaneously is intentionally avoided. Heroes retain their HP, resource bars, current board, support inventory and round number between waves. A wave ends only after its last minion is defeated.

## Adventure nodes

| Node | Faction | Existing approved background | Next |
| --- | --- | --- | --- |
| 1 | The Rotting Grove | `the-ashen-grove.png` | The Ashen Covenant |
| 2 | The Ashen Covenant | `the-burning-lumbermill.png` | The Shattered Laboratory |
| 3 | The Shattered Laboratory | `research-forgotten-lore.png` | The Iron Brood |
| 4 | The Iron Brood | `the-signal-tower.png` | The Drowned Hunt |
| 5 | The Drowned Hunt | `the-broken-sluice.png` | The Fallen Constellation |
| 6 | The Fallen Constellation | `the-signal-tower.png` | Final wave encounter |

The path includes the first Rotting Grove fight, an Ashen Covenant/Shattered Laboratory narrative fork, convergence at Iron Brood, and then Drowned Hunt and Fallen Constellation. Sandbox mode permits selecting any node for testing, regardless of story order. There is no cloud path-clear claim.

## Balance and ability contract

- Each minion has **48–88 HP**, one countdown power, and individual power damage of 5–9 or no direct damage. Existing two-star bosses have substantially more HP and multiple powers.
- Minions gain **one resource of their own power color per enemy turn even when no correct-color match occurs**, up to 20 in the shared bucket. Regular enemy matching also charges the existing shared pools. Move selection favors colors needed by living, unstunned minions and preserves countdown tiles on dead-board reshuffles.
- Up to two countdowns may be placed per enemy turn, with a hard cap of four active. Each costs 4–5 resource and telegraphs a two- or three-enemy-turn delay; a freshly placed tile does not count down immediately.
- Clearing the tile or defeating its owner removes the pending attack. Hero Watcher counterspell can cancel creation or detonation, using the existing combat animation path.
- Countdown effects include frontline and team damage, color conversion, tile destruction by cross/row/column/diagonal/2×2 patterns, swapping, rotating 2×2 areas, shifting a row, temporary tactical resource drains and fortifying ordinary tiles.
- Enemy match damage is scaled to **55%** in minion fights. Ordinary hero abilities and target legality remain in the existing combat engine.
- Exactly one new faction's set is displayed per encounter. Wave 2 retains remaining shared enemy resources, allowing a change of power pressure.

## Manual verification before considering live rollout

1. Open Two-Star Combat Sandbox at the new visible build marker. Choose any Minion Wave option; choose three unique two-star heroes.
2. Confirm correct 3-minion sprites, background, HP and power labels. Check opponent resource gain without matching their colors.
3. Confirm countdown timer appears, does not tick on creation, can be matched away, and executes the advertised pattern at zero.
4. Kill a countdown caster to verify its effect disappears. Defeat the first three enemies and verify the other two enter without resetting hero HP or the board.
5. Defeat the final two and verify the encounter completes once. Check defeat/retry, mobile layout, different power colors, Watcher counters and the six backgrounds.
6. Run `node minion-waves.test.js`, the existing Node test suites, `node tools/validate-content.js`, and `node tools/check-build-version.js`.

**Limitations:** this is not a production adventure chapter. Cloud progression, award receipts, checkpoint recovery across wave boundaries and multi-stage persistent admission require separate work before a live release. The backgrounds are chosen from the existing approved set, not newly generated art.

Countdown balance (I1.16.429): triple direct damage and drain; expanded patterns, up to seven conversions, three to five fortifications, multiple swaps, 3×3 perimeter rotation and row shifts. Board-changing effects resolve enemy cascades. Hold a countdown for 550 ms to inspect its owner, remaining duration, effect and countermeasures.
