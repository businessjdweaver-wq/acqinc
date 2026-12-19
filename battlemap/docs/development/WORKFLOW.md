# Efficient development workflow

Use from the repository root unless a command says otherwise. See [AGENTS.md](../../AGENTS.md) for standing rules and [INDEX.md](INDEX.md) for routing.

## Choose the smallest sufficient workflow

| Task | Default |
| --- | --- |
| Quick (label, isolated layout or hotkey) | Locate handler/markup, edit, relevant syntax/UI check. No separate planning phase. |
| Repair (regression) | Confirm expected behavior; trace the failing path; reproduce or write a focused regression test; patch and verify. |
| Feature (new behavior) | State acceptance criteria and affected systems; implement in bounded phases; verify the feature and relevant existing contracts. |
| Audit (intermittent/cross-system) | Gather targeted evidence, test hypotheses, record findings and remaining uncertainty; avoid speculative patches. |

If the intended behavior is unclear or the change crosses a permission, schema, deployment, or architecture boundary, resolve that decision before expanding scope. If a task is clearly bounded and authorized, finish it without repeated permission requests for ordinary intermediate steps.

## Retrieve context progressively

1. Confirm target branch and local status. Use the index to pick a subsystem, not to read the entire project.
2. Search relevant files for the symptom, handler, state field, or exact symbol; inspect definitions and necessary callers. For example, `rg -n 'battlemapBuild|studio-bootstrap' battlemap/index.html battlemap/studio-bootstrap.js`.
3. Inspect the relevant test and any linked design notes. Read additional code only when the dependency or failure path justifies it.
4. Make a minimal diff; examine `git diff --stat` and the changed hunks. Use `git diff --check`. Never reset unrelated changes.

## Checks (Node 24)

From the repository root, use the dependency-free runner:

- Subsystem: `node battlemap/tools/check.cjs movement` (multiple names accepted; use `--help` for the list).
- Changed: `node battlemap/tools/check.cjs --changed` (compares committed branch changes against local `origin/main` plus staged, unstaged, and untracked files; refresh the base first, or supply `--base-ref <ref>`).
- Plan only: append `--dry-run` to list selected test paths without running them.
- Full: `node battlemap/tools/check.cjs --all` (top-level tests, nested `tests/` and `tools/` tests, including hover).
- Database: `node battlemap/tools/check.cjs --database` (local PGlite tests; requires `@electric-sql/pglite` installed where the Supabase tests can resolve it). Add `--database` to other modes, or use `--changed` for SQL/migration/test changes. No live database writes.
- Add `--verbose` for full TAP output; default reports counts and failing diagnostics. Run a specific test directly with `node --test battlemap/<file>` if narrower verification is appropriate.
- Syntax: `node --check <changed-js-file>`; shared-scope changes also need integration/functional checks.

[Battlemap CI](../../../.github/workflows/battlemap-ci.yml) checks release marker consistency and runs the full client test runner on matching pull requests. Supabase suites remain separate; the changed-file runner expands SQL changes to client plus database suites and fails clearly if PGlite is missing. Shared runtime files or unmapped Battlemap paths conservatively expand to all client tests. Documentation-only changes need path and diff validation, not gameplay tests or build increments.

For UI changes verify the relevant user role, interactions, and actual visible version if a runtime release is intended. For multiplayer changes include unrelated remote events and relevant conflicting/reconnecting clients where feasible. Clearly distinguish automated, manual, and unperformed checks.

## Release preparation

When a runtime release is authorized:
1. Refresh the target branch and check `node battlemap/tools/release.cjs --check`. Preview the next version with `--next --dry-run`; execute `--next` only when preparing an authorized runtime release. It updates exactly three known `index.html` markers and refuses drift or a working version different from the base (default local `origin/main`, optional `--base-ref <ref>`). Check for concurrent releases before merging; the script never fetches or reserves remote versions. The bootstrap derives its component cache key from the visible build. If new entry points/cache markers are introduced, review the marker contract rather than bypassing the check.
2. Run relevant and integration checks; handle migration order only as explicitly authorized and documented.
3. Review the diff, commit/PR within scope, and follow authorized merge/deployment procedure. Verify the served build and affected behavior if browser access is available. Do not assert publication just because a commit exists.

The release helper does not stage, commit, push, merge, migrate or deploy. Tooling-only changes do not increment the runtime build. Prefer short output showing counts, failure messages and necessary evidence over verbose logs.

## Compact handoff/report

Record in the associated issue/PR or handoff only when useful:

- Task, branch/base/commit, acceptance criteria and status.
- Confirmed findings and disproved hypotheses (with file/symbol or evidence).
- Changed files; remaining changes and next action.
- Checks run, outcomes, unverified behaviors and blockers.
- Build version if changed; release/migration authorization still needed.

Do not repeat the entire investigation in each progress update. Do not fabricate exact usage/token counts; record available timing or work proxies only when useful.
