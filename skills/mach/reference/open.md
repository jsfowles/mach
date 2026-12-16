# Open the board

For review or iteration locate the existing board first. Do not create a replacement for a missing board.

Use the given folder, then look for `.mocks/<task>/` in the checkout and `~/Documents/mocks/<task>/`. For a new task use the checkout when available. In a Git checkout, locally exclude `/.mocks/` via `git rev-parse --git-path info/exclude`. Keep one task per board. Start another before exceeding eight options.

For one lightweight component with the Visualize plugin and inline rendering, follow [INLINE.md](INLINE.md) for rendering, checks and handoff. Keep the manifest. Use the board for pages, photos, Claude or a failed inline render.

Run from the project. Set M to this installation's `board/mock.mjs` and D to the task folder. Pick one start command. For the example use `node "$M" demo` instead.

```sh
M="<skill folder>/board/mock.mjs"
D=.mocks/salon
node "$M" start "$D" --title "Salon hero" --brief "Help busy salon owners book a demo."
# Or resume the requested options with their picks, sources and comments
node "$M" start "$D" --only 01,03
```

Omit `--only` for board-wide work or unknown IDs. For one named guide use `--brand studio-design`. Use `--no-brand` for a supplied guide path or an explicit opt-out. Never substitute a different guide for a broken selection. Use `--local` for inline work or known offline use. Leave shared hubs running.

If the existing hub is **unreachable**, use `summary "$D" --local` for a read-only snapshot. Keep shared files and feedback untouched until access returns. Report blocked writes.

If loopback is blocked with no running hub, skip serve. Keep the manifest and original files. For local HTML with relative assets, run `node "$M" offline "$D"` after edits and give the printed file path. This local comparison needs its folder and has no saved review controls. Use `--only A,B` to limit options. Server-dependent pages still need a working hub. Never rebuild the board shell or write a custom packager. Retry blocked capabilities only after access changes.

New pages default to phone (390×844), tablet (820×1180) and desktop (1440×900). Keep existing board sizes unless asked to change them. For components or requested sizes, set `sizes` in the new board's manifest to fit the task.

Use [BOARD.md](BOARD.md) on demand for the manifest, nonstandard sizes, dev servers, annotations, controls, ngrok sharing or troubleshooting. Share externally only on request. Run `node "$M" help` for command syntax.
