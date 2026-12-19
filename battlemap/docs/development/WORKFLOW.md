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

## Existing checks (Node 24)

Examples from the repository root:

- Focused: `node --test battlemap/studio-room-revision.test.cjs battlemap/studio-scene-autosave.test.cjs`.
- Hover: `node battlemap/tests/hover-altitude.test.cjs` (standalone assertions; not included in current CI glob).
- Full current CI equivalent: `(cd battlemap && node --test *.test.cjs *.test.js)`.
- Syntax: `node --check <changed-js-file>` where appropriate; shared-scope changes also need bootstrap integration/functional checks.
- Database: relevant `supabase/tests/*.pglite.test.cjs` with `@electric-sql/pglite` available; consult linked deployment/verification notes. Do not use production data to test.

[Battlemap CI](../../../.github/workflows/battlemap-ci.yml) runs the top-level Node test glob on matching pull requests. It does not currently include the nested hover test or Supabase suites. Expand checks for shared infrastructure; run the full suite for integration/release as warranted or CI requires. For Markdown-only edits, validate paths, commands and diff scope; no gameplay test or version increment is needed.

For UI changes verify the relevant user role, interactions, and actual visible version if a runtime release is intended. For multiplayer changes include unrelated remote events and relevant conflicting/reconnecting clients where feasible. Clearly distinguish automated, manual, and unperformed checks.

## Release preparation

When a runtime release is authorized:
1. Verify the base and next unused build; synchronize visible `#battlemapBuild`, CSS and bootstrap cache query values in `index.html`, and any other affected runtime references. The bootstrap derives its component fetch cache key from the visible build.
2. Run relevant and integration checks; handle migration order only as explicitly authorized and documented.
3. Review the diff, commit/PR within scope, and follow authorized merge/deployment procedure. Verify the served build and affected behavior if browser access is available. Do not assert publication just because a commit exists.

No dedicated release or changed-system test runner exists yet; use these actual commands until a verified utility replaces them. Prefer short output showing counts, failure messages, and necessary evidence over verbose logs.

## Compact handoff/report

Record in the associated issue/PR or handoff only when useful:

- Task, branch/base/commit, acceptance criteria and status.
- Confirmed findings and disproved hypotheses (with file/symbol or evidence).
- Changed files; remaining changes and next action.
- Checks run, outcomes, unverified behaviors and blockers.
- Build version if changed; release/migration authorization still needed.

Do not repeat the entire investigation in each progress update. Do not fabricate exact usage/token counts; record available timing or work proxies only when useful.
