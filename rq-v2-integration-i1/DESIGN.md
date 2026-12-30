# Woodland player interface

Use retro-fantasy.css for player screens. Scope rules by data-rq-retro and the owning section. The battle dialog, combat page, embedded combat controls and sandbox HUD have independent styling. Keep their geometry, typography, effects and resource colors intact.

## Visual language

Use Helvetica with Arial and sans-serif fallbacks. Pair ivory text (#fff2d8) with pine (#10271d) and raised moss (#2e4a3b). Use gold trim (#e5c889) for landmarks and honey fills with dark text for the main action. Preserve semantic colors, affordability, selection, rarity and disabled states. Use crisp pixel emblems beside text labels.

## Layout and interaction

- Use a continuous ivory Focus surface with one of six approved character vignettes. Shuffle all six once per cycle, changing only with the primary task and avoiding consecutive repeats. Starting or resuming an active timer opens the fixed dark forest with the large ivory clock and collapses the queue. Pausing returns to the task-first layout. Tap elapsed time to toggle the large clock. Keep redemption separate. Opening the queue switches to the compact layout. Preserve the bottom tab bar and two-arc quick menu across Focus, Manage and Play. Keep other utilities in the header menu. No seasonal or weather variants. Use compact task rows in Manage.
- In Play, lead with the illustrated path. Stack destinations on phones and show three columns from 760px. Keep descriptions and visible keyboard focus.
- Keep the path banner out of party selection. Give roster cards depth, the shop a warm background and reward reveals a gold frame.
- Aim for 44px primary touch targets. Preserve keyboard activation, existing links and dialog behavior. Keep feedback immediate without moving adjacent controls.
- Run node tests/woodland-player.cjs from this directory after changes. Check the shared release marker and versioned stylesheet URL.

In the power-card inbox, lead with subclass or role, then first name and card counts. Separate rows with thin rules. The sprite opens a full-size preview independently of the power disclosure.

Roster cards, character profiles and inbox sprite previews display the full figure centered within a fixed stage. Measure visible alpha bounds for consistent scale across differently padded source images. Apply the combat creature-size ratios, including Pip’s legacy small size. Original art and battle layout remain untouched.

Keep Economy E1, historical currency reconciliation, the local/server combat ticket breakdown and test-ticket grant, and cloud sync status/actions in collapsible Settings sections. Preserve all maintenance controls and safeguards. Play retains its compact gold/ticket totals, primary Match-3 launch and paid encounter resume, plus battle-specific feedback. The Manage cloud shortcut remains available. Cloud status must not replace the battle status.
