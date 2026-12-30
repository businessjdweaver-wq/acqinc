# RQV2 development task: custom snooze in unfinished-task review

Acceptance criteria: Each unfinished task offers Custom snooze, opening the existing scheduler with presets and exact date/time. Saving removes it from the launch review until its deadline; cancel leaves it unchanged. Prerequisite holds are also respected. Preserve planner occurrences and ordinary snooze rewards/Undo. Clear obsolete planner release timers so they cannot override the chosen snooze.
Expected files: index.html (owned by Codex), planner-workflow.js, planner-workflow.test.js, release.js, this record.
Dependencies: Existing snooze scheduler. None blocking.
Priority: P1. Effort: Low. Integration owner: Codex; no workers.
Approval: User requested the workflow correction; prior push/merge authorization retained for phone testing.
Verification: Planner tests, required Node CI suites, content validation, static build markers. Phone/browser verification remains owner-performed.
Build: I1.16.606.
