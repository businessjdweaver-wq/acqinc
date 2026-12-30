# RQV2 development task: planner-first workflow

Acceptance criteria:
- Open Dayplanner on launch, with a prominent navigation button and build version.
- Each planner row opens its existing task controls, including editing, completion/credit, and focus timers.
- First launch prompt reviews unfinished occurrences whose configured section has ended, including previous dates. Move to the current/next section, delete through the existing confirmation/Undo path, or complete through the normal credit/reward flow.
- Empty current planning day prompts for at least one task. After the final section, plan tomorrow. Offer unsnoozed Manage tasks oldest first (undated legacy records use existing order), search, text, camera, and image selection.
- A single random draw per page launch offers batch stash capture with probability 0.1, after planning prompts. Explicitly postponing planning also advances to this offer. Returning from the camera does not count as a launch.
- Batch capture supports repeated camera shots, multiple selected images, editable notes, removal, discard confirmation, and Save all. Failed saves retain the stack; retry uses stable IDs. Photo backup uses the existing queue.

Expected files: index.html (shared, owned by Codex for this task), planner-workflow.js, planner-workflow.test.js, release.js, this task record.
Dependencies: existing planner slots, task mutation/Undo, completion credit flow, local photo storage and backup queue. None blocking.
Priority: P1 - Next.
Effort: Medium - Bounded change with integration work.
Integration owner: Codex; no delegated workers.
Verification: Node planner regression tests, inline script syntax compilation, existing Node suites, tools/check-build-version.js. Owner checks mobile camera, modal layout, and the visible build marker on device.
Approval: Implementation authorized by user. No production data mutations or deployment requested.
Build: I1.16.605 (integrated with main I1.16.604 before publication).

Verification result: 10 new planner/capture tests pass, inline JavaScript syntax compiles, and all 13 entry points pass the canonical build-marker check. Full Node run: 245 tests, 214 passed, 31 failed. The unchanged pre-task source reproduced the identical 31 failure names (235 tests, 204 passed). Failures concern existing combat, character powers, sprite assets, and camera geometry. Browser/device checks were not performed, per AGENTS.md.

Publication integration: retained main's Settings/economy changes and adapted the new phone navigation to include Dayplanner. Release increased to I1.16.605. Planner tests plus required CI suites: 40/40 pass. Content registry and all 13 build markers pass. Broad suite: 292 tests, 250 pass, 42 fail; unchanged main I1.16.604 reproduces all 42 failures.
