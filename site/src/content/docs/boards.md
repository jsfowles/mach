---
title: Boards and handoff
description: Compare designs, ask for revisions in chat, and build the round you choose.
order: 4
---

## Try an option

Open the **Board** link. Click or tap a preview to try it. Press <kbd>Esc</kbd> or use **Fit** to return to the board.

**Cut** hides a design. You can choose **Undo** right away. To bring it back later, open the cut count at the top and choose **Restore**. You can leave every design on the board.

An option is a direction. A round is a saved revision of that option. In `02/3`, `02` is the option and `3` is the round. Small edits stay in the same place on the canvas. Open **+N earlier** to see previous rounds.

## Revise and compare

Name the option or round in chat and say what to change.

> Use 02/3. Keep the layout and make the next action easier to find.

Use [compare](/docs/commands/#compare-and-review) when you want to see saved rounds together. Mach stores the board under the project's `.mocks` folder. Worktrees of the same repo use the same boards.

## Share a board

A **read-only export or published link** lets someone try the included previews. Republish to update a published snapshot. Access depends on the host you choose.

A **live review link** lets people try the previews and see updates as you work. Only the local board lets you cut and restore designs. Live sharing through ngrok opens all current and future boards in that hub’s workspace to anyone with the link. Use it only if that scope is appropriate and stop sharing when the review ends.

See the [sharing reference](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/share.md) for publishing, access, and export commands.

## Build your chosen round

Tell Mach which round to build, where it belongs, and what to change. Mach saves the pick and writes a handoff with the source, scope, decisions, and relevant project rules.

> /mach build 02/3. Replace only the event page hero. Keep the navigation and the schedule below it.

See the [board reference](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/BOARD.md) for file layout, CLI commands, and recovery.
