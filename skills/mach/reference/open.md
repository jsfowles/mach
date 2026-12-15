# Open the board

For review or iteration locate the existing board first. Do not create a replacement for a missing board.

Use the given folder, then look for `.mocks/<task>/` in the checkout and `~/Documents/mocks/<task>/`. For a new task use the checkout when available. In a Git checkout, locally exclude `/.mocks/` via `git rev-parse --git-path info/exclude`. Keep one task per board. Start another before exceeding eight options.

For one lightweight component with the Visualize plugin and inline rendering, follow [INLINE.md](INLINE.md) for rendering, checks and handoff. Keep the manifest. Use the board for pages, photos, Claude or a failed inline render.

Set M to the absolute path of `board/mock.mjs` **in this installation**. Run `node "$M" doctor` for setup problems. For the example, run `node "$M" demo` and use the printed folder and link. Start new tasks like this

```sh
M="<skill folder>/board/mock.mjs"
D=.mocks/salon
node "$M" init "$D" --title "Salon hero"  # new only
node "$M" serve "$D"
```

On resume, run the full `node "$M" summary "$D"` first. Use its round sources and system path. Serve only if needed. Send the local link immediately and open it in the built-in browser if available. Leave the shared hub running. Only forget a board on request.

New pages default to phone (390×844), tablet (820×1180) and desktop (1440×900). Keep existing board sizes unless asked to change them. For components or requested sizes, set `sizes` in the new board's manifest to fit the task.

Use [BOARD.md](BOARD.md) on demand for the manifest, nonstandard sizes, dev servers, annotations, controls, ngrok sharing or troubleshooting. Share externally only on request. Run `node "$M" help` for command syntax.
