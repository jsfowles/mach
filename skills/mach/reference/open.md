# Open the board

For review or iteration locate the existing board first. Do not create a replacement for a missing board.

Use the given folder, then look for `.mocks/<task>/` in the checkout and `~/Documents/mocks/<task>/`. For a new task use the checkout when available. In a Git checkout, locally exclude `/.mocks/` via `git rev-parse --git-path info/exclude`. Keep one task per board. Start another before exceeding eight options.

For one lightweight component with the Visualize plugin and inline rendering, follow [INLINE.md](INLINE.md) for rendering, checks and handoff. Keep the manifest. Use the board for pages, photos, Claude or a failed inline render.

Set M to the absolute path of `board/mock.mjs` **in this installation**. Run `node "$M" doctor` for setup problems. For the example, run `node "$M" demo` and use the printed folder and link. For generation or revision, run browser-qa when available, then `node "$M" doctor --preflight` once before serving. Reuse its hub and Chromium results for the batch. Start new tasks like this

```sh
M="<skill folder>/board/mock.mjs"
D=.mocks/salon
node "$M" init "$D" --title "Salon hero"  # new only
node "$M" serve "$D"  # only if the hub is running or available
```

If the existing hub is **unreachable**, use `summary "$D" --local` for a read-only snapshot. Keep shared files and feedback untouched until access returns. Report blocked writes.

If loopback is blocked with no running hub, skip serve. Keep the manifest and original files. For local HTML with relative assets, run `node "$M" offline "$D"` after edits and give the printed file path. This local comparison needs its folder and has no saved review controls. Use `--only A,B` to limit options. Server-dependent pages still need a working hub. Never rebuild the board shell or write a custom packager. Retry blocked capabilities only after access changes.

Unless the hub is unreachable, resume with the full `node "$M" summary "$D"` first. Use its round sources and system path. Serve only if needed. Send the local link immediately and open it in the built-in browser if available. Leave the shared hub running. Only forget a board on request.

New pages default to phone (390×844), tablet (820×1180) and desktop (1440×900). Keep existing board sizes unless asked to change them. For components or requested sizes, set `sizes` in the new board's manifest to fit the task.

Use [BOARD.md](BOARD.md) on demand for the manifest, nonstandard sizes, dev servers, annotations, controls, ngrok sharing or troubleshooting. Share externally only on request. Run `node "$M" help` for command syntax.
