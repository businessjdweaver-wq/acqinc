# RQV2 development task: same-day snooze into Dayplanner

Acceptance criteria:
- Offer direct presets for the remaining configured sections of the current local day.
- Timed snoozes within a configured section of today move the same task reference to that section, collapsing duplicate same-day and unfinished prior-day occurrences while retaining separately scheduled future dates.
- Preserve the requested wake time, including exact and duration snoozes, and use the existing task change, Undo, reminder, reward and snapshot paths. Future-date, gap-time and prerequisite-only snoozes do not move planner occurrences.
- Planner saves must not overwrite an active explicit snooze with a planner-created release timer.

Expected files: index.html (shared, integration owner), planner-workflow.js, planner-workflow.test.js, release.js, this record.
Dependencies: existing configured Dayplanner periods, task snapshots, snooze and reward flow. None blocking.
Priority: P1 - Next. Effort: Low - scoped.
Integration owner: Codex; no delegated workers.
Approval: User authorized implementation and PR only; no merge, deployment or production data changes.
Build: I1.16.608.
Verification: 46/46 Node tests passed (planner-workflow and required RQV2 CI suites); 12 content records validated; all 13 static build markers use the canonical version. Browser/device and live cloud checks are owner-performed.
