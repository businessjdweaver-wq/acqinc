# Random encounter regressions — I1.16.584

RQV2 development task. Integration and shared-file owner: Codex.

Acceptance criteria:
- Countdown minion sprites use compact, uncropped ground frames and retain rank depth.
- Randomized encounters tick minion countdowns once per enemy turn, preserving the creation-turn grace period, locked pauses, owner defeat cleanup, and one detonation.
- Magnifying Glass can disarm minion and ledger countdowns, removing protection first and preserving the underlying tile color.
- Faultline deals its frontline damage without a fortified target. When a hostile fortified target exists it can strip one layer; cancelling selection is free.

Expected files: `combat49.html` (shared, owned by Codex), `release.js`, focused regression tests, sprite test harness dependencies, this task record.

Dependencies: None. Based on main build I1.16.583.

Priority: P1 — Next. Effort: Medium — bounded integration work.

Verification: Node regression suites, existing RQV2 Node suites, static build-marker check and diff check. Browser/device verification is owner-performed under AGENTS.md.

Approval requirements: No additional implementation approval. Publication/deployment requires separate owner authorization.

Verification results:
- 32 focused tests passed, including six new regressions, randomizer coverage, minion catalog, enemy powers, formation, and release checker.
- All 13 entry points use I1.16.584 through the existing visible marker and versioned asset loader; source verification only.
- The broader Node run remains failing in 11 existing suites: combat-condition-inspection, grimm-hester, unlock-pattern, woodland-camera, content/registry, bleed-out-fallback, legacy-power-baseline, modular-drafts, nacre-sandbox-preview, ordinary-tile, and twilight-absolution.
- Compared those suites against the original HEAD combat/release sources using the same harness setup: all 11 also fail there. The new regression suite fails against HEAD and passes with this patch. Sprite harnesses now supply the registry dependency required by the existing granary profile code.
- No browser/device or publication verification performed.
