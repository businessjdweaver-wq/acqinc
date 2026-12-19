# Battlemap Studio development rules

Scope: `battlemap/` in `businessjdweaver-wq/acqinc`. Work from the current target branch, normally `main`. Follow any more specific instructions and the user's requested scope.

## Context and usage efficiency
- Read this file once per task. Use [INDEX.md](docs/development/INDEX.md) to locate the affected subsystem; open only the linked guide(s) and existing documents relevant to the task. Read [WORKFLOW.md](docs/development/WORKFLOW.md) when selecting checks, handling a release, or handing off work.
- Prefer local Git, `rg -n` with paths/globs, bounded `sed -n` excerpts, and targeted diffs. For cross-file JS symbols use `node battlemap/tools/context.cjs --symbol <name>` or `--system <subsystem>`; treat static call candidates as leads, not resolved bindings. Find definitions and callers before reading whole files. In particular, do not routinely dump `studio-engine.js`, `studio-interactions.js`, assets, scene JSON or raw logs into context.
- Start with the smallest plausible investigation. Expand to neighboring systems only when calls, shared state, tests, or diagnostic evidence require it. Do not repeat a successful search or test on unchanged relevant inputs.
- Reuse existing code, tests, scripts and documented decisions. Check an associated issue or handoff if available; verify it against current code. Do not reconstruct known history or invent function names.
- Prefer ordinary scripts for deterministic tasks; keep command output short, retain exact failures, and inspect detailed logs as needed. Avoid unnecessary agents, retries, long plans, or work outside scope. Delegate only with authorization; do not automatically escalate reasoning effort.

## Implementation
- For a small, unambiguous edit, implement directly. For a regression, identify the actual failure path and add or extend a focused regression test where practical. For cross-system features or uncertain architecture, plan bounded phases and stop for material design decisions.
- Keep changes localized; avoid unrelated formatting, refactors, or duplicate implementations. Preserve user-approved gameplay, DM/player permissions, multiplayer behavior, save/import compatibility, and accessibility.
- The browser bootstrap combines ordered sources in one shared lexical scope. Files are not isolated ES modules: check shared symbols, init order, and call sites before moving or renaming declarations.
- Do not overwrite another worker's changes or discard uncommitted work. Use a separate branch/worktree for concurrent changes; coordinate shared files.

## Verification
- Run the smallest meaningful relevant checks first; widen for shared-state, rendering, synchronization, security, or database changes. A passing test only covers what it actually exercises.
- Use `node battlemap/tools/check.cjs <subsystem>`, `--changed` or `--all` (Node 24); see WORKFLOW.md for database checks and options. Verify changed UI in the relevant DM/player mode when available. Do not claim browser or live multiplayer verification unless performed.
- Do not rerun passing checks without changed relevant inputs, a required integration/release gate, or new evidence. Do not skip required checks to save usage.
- Keep durable documentation current when behavior, routing, or verification commands materially change. Avoid maintaining two competing sources of truth.

## Release and completion
- Every published runtime change requires a new unique visible build number and synchronized cache markers. Use `node battlemap/tools/release.cjs --check` and `--next --dry-run` / `--next` against a refreshed target branch. Never derive the next version from old comments. Documentation-only changes do not require a runtime version bump.
- Prepare and verify the authorized scope; do not merge, publish, apply migrations, or modify live data without applicable authorization. Use disposable rooms/data for multiplayer and database testing.
- Report the change, affected files, tests and limitations, commit/PR, and build version when changed. If a task must stop, use the compact handoff in WORKFLOW.md. Do not claim completion beyond the evidence.
