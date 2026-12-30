# RQV2 development task: Manage focus into Dayplanner

Acceptance criteria:
- Focusing an existing Manage task via Main/Other Focus, Current Mission, quick Focus now, photo/reminder focus or newly checking Focus in the editor adds the same task reference to today's configured section.
- Preserve existing placements (including other dates); do not add a second occurrence if the task is already on today's plan.
- Before the first section or in a gap, choose the next configured section; after the final section use today's last section, not tomorrow.
- Removing focus does not unschedule a task. Completion, snoozing, focus timers, Undo and task snapshot sync retain their existing behavior.

Expected files: index.html (shared, integration owner), planner-workflow.js, planner-workflow.test.js, release.js, this record.
Dependencies: existing planner task-reference schema and task mutation/snapshot path. None blocking.
Priority: P1 - Next. Effort: Low - scoped.
Integration owner: Codex; no delegated workers.
Approval: Implementation and PR only; no merge, deployment or production data changes.
Build: I1.16.609.
Verification: 49/49 focused planner and required RQV2 CI Node tests passed; 12 content records validated; all 13 release markers use the canonical version. Browser/device and live cloud verification remain owner-performed.
