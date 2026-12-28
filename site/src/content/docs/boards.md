---
title: Boards and handoff
description: Organize options and rounds, collect feedback, and take a kept design into your project.
order: 4
---

## Try an option

Open the **Board** link Mach gives you. Click into an option to try it. Press <kbd>Esc</kbd> to return to the board. Use **Keep** on the designs you want to revisit and **Comment** to ask for changes.

An option is a direction. A round is a saved revision of that option. In `02/3`, `02` is the option and `3` is the round. Small edits stay in the same place on the canvas. Open **+N earlier** to see previous rounds.

## Revise and compare

Use the board’s **Iterate** button or describe the change in chat. Pick a round and say what to carry forward.

> Use 02/3. Keep the layout and make the next action easier to find.

Use [compare](/docs/commands/#compare-and-review) when you want to see saved rounds together. Mach stores the board under the project's `.mocks` folder. Worktrees of the same repo use the same boards.

## Share a board

A **read-only export or published link** lets someone try the included previews. Republish to update a published snapshot. Access depends on the host you choose.

A **live review link** lets people leave comments and change picks on the working board. Live sharing through ngrok opens all current and future boards in that hub’s workspace to anyone with the link. Use it only if that scope is appropriate and stop sharing when the review ends.

See the [sharing reference](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/share.md) for publishing, access, and export commands.

## Build a kept round

Tell Mach which round to build, where it belongs, and what to change. Mach saves the pick and writes a handoff with the source, scope, decisions, and relevant project rules.

> /mach build 02/3. Replace only the event page hero. Keep the navigation and the schedule below it.

See the [board reference](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/BOARD.md) for file layout, CLI commands, and recovery.
