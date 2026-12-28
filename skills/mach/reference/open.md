# Open the board

For review or iteration locate the existing board first. Do not create a replacement for a missing board.

Every project keeps its own boards in `.mocks/<task>/` at the project root. Worktrees share the ones in the main checkout. Run from a worktree with the same relative path. `start` saves the board in the main checkout and leaves a link, so files written to `.mocks/<task>/` land there too. If it prints that it could not link, use the folder it prints.

Before a new board, run `node "$M" list .` for this project’s boards. If one already covers the task, resume it and add to it. Start another only for a separate task. Plain `list` finds older boards saved elsewhere.

Put a new board in the project the work is for, even when the chat runs in another folder. Never use Documents, the home folder or a folder shared between projects. `start` refuses them. If no project fits, ask which folder to use. `start` keeps `.mocks` out of the project’s commits. Keep one task per board. Limit each temporary plan to eight options. Keep a [flow](flow.md) together across batches.

For one lightweight component with the Visualize plugin and inline rendering, follow [INLINE.md](INLINE.md) for rendering, checks and handoff. Keep the manifest. Use the board for pages, photos, Claude or a failed inline render.

Run from the project. Set M to this installation's `board/mock.mjs` and D to the task folder. Pick one start command. For the example use `node "$M" demo` instead.

```sh
M="<skill folder>/board/mock.mjs"
D=.mocks/salon
node "$M" start "$D" --title "Salon hero" --brief "Help salon owners book a demo. Keep the form. Compare ways to introduce it."
# Revise a known local HTML round. This also returns feedback and a draft.
node "$M" start "$D" --from 01/1
# Bring in only the other rounds the user named
node "$M" start "$D" --from 01/3 --refs 01/1,03/2
# Multiple options, unknown round or live URL
node "$M" start "$D" --only 01,03
```

For new work use one clearly related board from the project or one the user named. Skip broad searches. Read its feedback once.

- If it could resolve an ambiguity, run `node "$M" summary .mocks/previous-task --decisions` **before asking**. For exact references use `--refs 01/2` instead.
- Otherwise append `--prior .mocks/previous-task` to the new board’s `start`. Skip this if the feedback is already in context.

Both `--decisions` and `--prior` print up to four decisions locally, favoring kept rounds.

Use the specific parts people liked and avoid repeating cuts. A pick alone gives no reason. Check the referenced source for details. Keep private feedback outside the new brief. If the goal changes, update the existing brief with `node "$M" brief "$D" "…"`.

If `start` prints **First use**, ask once in chat which view to start with on new boards (desktop, mobile or both). Save the answer with `node "$M" view desktop`, `mobile` or `both`, then retry. Use the same command to change the default when asked. If the user already specified a view for this task, pass `--view desktop|mobile|both` on creation and leave the saved choice alone.

Keep adds the other screen to that round. Use `--view desktop-only` or `mobile-only` for a fixed size. Include tablet only on request with `--tablet`, `--view tablet` for tablet alone or `node "$M" tablet "$D"` on an existing board. Keep existing sizes otherwise. For custom components set the new board’s `sizes` and remove `polish`.

Omit `--only` for board-wide work or unknown IDs. For one named guide use `--brand studio-design`. Use `--no-brand` for a supplied guide path or an explicit opt-out. Never substitute a different guide for a broken selection. Use `--local` for inline work or known offline use. Leave shared hubs running.

If the existing hub is **unreachable**, use `summary "$D" --local` for a read-only snapshot. Keep shared files and feedback untouched until access returns. Report blocked writes.

If loopback is blocked with no running hub, skip serve. Keep the manifest and original files. For local HTML with relative assets, run `node "$M" offline "$D"` after edits and give the printed file path. This local comparison needs its folder and has no saved review controls. Use `--only A,B` to limit options. Server-dependent pages still need a working hub. Never rebuild the board shell or write a custom packager. Retry blocked capabilities only after access changes.

Use [BOARD.md](BOARD.md) on demand for the manifest, nonstandard sizes, dev servers, annotations, controls, ngrok sharing or troubleshooting. Share externally only on request. Run `node "$M" help` for command syntax.
