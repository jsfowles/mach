# Board

A board is a folder with a manifest and a local page. Its links are local by default. Only open trusted mocks and assets.

For requested ngrok sharing, follow [Share through ngrok](share.md#share-through-ngrok). Confirm that anyone with the link may view all current and future boards in the workspace. The link is read-only. `node "$M" share https://example.ngrok.app` allows that exact HTTPS origin. Use the review link from `serve` or `summary`. **Copy link** includes the round. `unshare` closes access without stopping local boards.

## First use and recovery

- Use Node.js 22 or newer. Run `node "$M" doctor` for setup and `node "$M" demo` for the example. Run `node "$M" help` with `M` pointing to this skill's `board/mock.mjs`.
- If the link stops responding, run `list` and `serve <dir>`. A busy hub can block a write. Wait and retry after checking `summary`. Never overwrite pending picks. Check `~/.mocks/hub.log` for startup errors.
- A broken manifest can leave a board showing its last good version. Run `check <dir>`, correct the listed issue, then confirm the board and summary agree.

## Folder

Boards live inside the project they are for. A worktree's new boards go in the main checkout, with a link left in the worktree, so they outlive it. If a sandbox blocks the main checkout, the board stays in the worktree. `start` and `init` refuse a new board anywhere else. A board made before that rule still opens where it is.

```
<project>/.mocks/<task>/
  board.json
  system/                     optional tokens, fonts, logo, images
  01-in-the-chair.html        option 01, round 1
  01-in-the-chair-r2.html     option 01, round 2
  05-before-opening.html
```

## board.json

An optional [flow](flow.md) maps steps and directions to persistent option IDs. `route` pins a particular revision per step. `plan.order` lasts only for the current batch. Existing boards keep their original options, rounds and links.

```json
{
  "v": 1,
  "title": "Hair salon hero",
  "brief": "Salon owner, hands busy, phone ringing. One action: book a demo.",
  "system": "system/tokens.css",
  "sizes": { "desktop": [1440, 900] },
  "polish": "phone",
  "options": [
    {
      "id": "01",
      "name": "In the chair",
      "axis": "Photo-led. The owner keeps working while the call is covered.",
      "note": "",
      "rounds": [
        { "src": "01-in-the-chair.html", "note": "First pass", "status": "open", "archived": true, "said": ["I like the copy"] },
        { "src": "01-in-the-chair-r2.html", "from": "01/1", "note": "Shorter headline, copy from round 1", "status": "kept" }
      ]
    }
  ],
  "log": []
}
```

- `system`: optional path to shared tokens. Use the `system` command to record its path without overwriting feedback.
- `sizes`: the frames each round gets, left to right, as `[width, height]`. Each frame is a real viewport of that size. Use one small size for a component, or a taller height to show more of a page.
- `polish`: optional extra viewport for kept rounds and their revisions. Desktop is 1440×900, phone 390×844 and tablet 820×1180. Existing boards keep their sizes.
- `from` identifies a source round. A `group` ties alternatives together. A tweak inherits its original position (`slot`). `archived` moves a round into history while preserving its file, votes, comments and link.
- `id`: a short string such as `"01"`.
- `axis`: the option's bet, in one line.
- `note`: the reviewer’s words about the whole option, in quotes, or a fault you know about. Add to it to keep earlier comments.
- `holds`: up to six short lines naming what the reviewer liked, which every later round must keep. `hold` writes them, and an option added `--from` another starts with its holds. The board shows them under the option as **Must stay**. `summary`, `start` and the handoff show them too.
- `rounds`: oldest first. `src` is a file in the board folder, or a full `http://localhost…` URL for a variant on a dev server. A file can carry a query string. A round's `note` says what changed in it. Keep it to one short line: the board shows it above the round's frames and trims what does not fit.
- `status`: on a round, `open`, `kept` or `cut`. The board saves Cut and Restore. The agent records a pick in chat. An option counts as kept when any of its rounds is kept, and as cut when every round is cut. An older board holds one `status` on the option instead: kept means its latest round and cut means every round. The first pick moves it onto the rounds.
- `draft`: true on a planned option that has landed but is not finished. The board shows **First pass, not finished yet** beside its idea. `add` sets it and `finish` clears it. The option then shows its total time and rounds, such as **4:12 total, 3 rounds**.
- `took`: milliseconds a planned option spent on the board's clock. The option's total adds an equal share of the rest of its run, such as setup and filling in. It leaves out time before `start` and rounds with no `finish`. Shared boards show no times.
- `asked`: a request saved by an older board. It stays local and appears in `summary`, `start` and the handoff.
- `said`: words about one round, as a list of quotes. Name the speaker when someone else supplied the feedback. Save feedback from chat with `quote`. Shared links omit these quotes.
- `hidden`: true takes the option off the canvas. It stays in the file.
- `kind`: `"system"` marks the System row, which `sheet` makes. It sits above the options, and `source` names the round its tokens came from. See [system](system.md).
- `plan`: the options named by `plan` and not added yet. The board shows a skeleton for each, with a clock on the one being made. `add` takes its option off, and `finish` clears the rest. After ten quiet minutes they read **Not finished**.
- `log`: the board appends each pick the reviewer makes. Leave it as it is.

## The command

Run `board/mock.mjs` from this skill. Set the path to match the installation.

```
M="<skill folder>/board/mock.mjs"
node "$M" start <dir> --title "Hair salon hero" --brief "Help salon owners book a demo."
node "$M" plan <dir> 01 "In the chair" "Photo-led." 02 "Before opening" "The empty salon."   # skeletons for what is coming. --drop clears them
node "$M" add <dir> 01 --name "In the chair" --axis "Photo-led." --src 01-in-the-chair.html --note "First pass"
node "$M" round <dir> 01 --from 01/1 --src 01-in-the-chair-r2.html --note "Shorter headline, copy from round 1"
node "$M" quote <dir> 01/1 "Reviewer liked the photo"
node "$M" note <dir> 01 "Fork fades into the rust background"
node "$M" hold <dir> 01 "The rust background"    # every later round keeps it. --drop 1 removes it
node "$M" keep <dir> 01/2   # also cut, open. With just 01, keep marks the latest round and cut or open marks every round
node "$M" hide <dir> 09        # also show
node "$M" audit <dir> 01/2                       # writes system/audit.md
node "$M" sheet <dir> --tokens system/tokens-r1.css --from 01/2
node "$M" handoff <dir> 01/2 --scope "One screen: /pricing"   # writes handoff.md
node "$M" built <dir> 01/2 --url http://localhost:3000/pricing   # show the live page for this round
node "$M" parity <dir> 01/2   # compare it with the saved mock at polish
node "$M" summary <dir> [--only 01,05 | --refs 01/2,05/1]
node "$M" check <dir>
node "$M" list [project]
node "$M" forget <dir>
```

- `start` creates and serves a board with a brief, resolves the brand and prints the start time. To resume, omit the title and brief. Use `--only 01,05` for focused feedback. See [open](open.md) for overrides.
- `init` makes the folder, `system/` and a `board.json` with the title, the default sizes and no options.
- `view desktop`, `view mobile` or `view both` saves a starting view in `$MOCK_HOME/view.json` (default `~/.mocks/view.json`). Use `--view` for a single new board. `tablet <dir>` adds tablet on request.
- Use `--group "$T"` on each alternative in a batch. `choose <dir> 01/2` archives just its siblings. See [iterate](iterate.md) for revisions, comparisons and new directions.
- `serve` puts the board on the shared server and prints two links, such as `Board: http://127.0.0.1:4310/b/hair-salon-hero/` and `Project boards: http://127.0.0.1:4310/?project=hair-salon`. It starts the server when none is running. Each workspace has its own server, list and port, so links stay the same across chats and one client's boards never appear beside another's. A board's workspace is the GitHub owner of its repo's `origin` remote. A `.mach/workspace` file in the board folder or any folder above it names the workspace instead, such as `mangomint`. Boards outside GitHub repos stay in the local workspace on port 4310. The Mach logo opens the project index across worktrees. The root URL opens the last project viewed, or the one with the newest visible mock on a first visit. If the sandbox blocks local listening, follow its permission rules. The server's list and log live in `~/.mocks/`.
- `plan`, `add`, `round`, `quote`, `note`, `hold`, `brief`, `system`, `report`, `keep`, `cut`, `open`, `hide` and `show` change `board.json`. Edits share a file lock with reviewer clicks. When a running hub has a different version with the same lock, the installed CLI writes timed edits directly. Write local files before registering them. Each revision of an option needs a distinct local source. Keep shared styles and scripts unchanged unless all their rounds should change. `quote` with just an option goes to its latest round.
- `summary` prints the link, brief, system path if set and every option with its rounds and quotes. Use `--only 01,05` to limit the options. Reading the summary leaves the board list unchanged.
- `handoff` writes `handoff.md` for the agent that builds a kept round: the source file, scope, decisions, marked parts, tokens or measured values, and what to settle before the first edit. It needs `--scope` and a kept round. `--rules FILE` replaces the default code rules. The file stays local. See [Build](iterate.md#build).
- `built` labels a kept round **Implemented** on the local board. With `--url` the local board and **Open page** use the running page at each size. If the local server goes offline, the board labels the saved mock and shows it until the server returns. `--drop` restores the mock. Shared boards always use the mock. The command warns about framing restrictions. A working link alone does not verify a match.
- `built --checkout DIR` names the implementation checkout when running from another directory. Mach checks the Git root of the local listener when available and reports when ownership is unverified. The checkout, branch and revision stay local.
- `parity` uses existing Playwright and Chromium from the implementation project. Serve the board first. Use `--ready SELECTOR` to wait for the same content in both pages. Inspect the viewport images, highlighted differences and `report.json` in the printed temporary folder. A pixel count alone cannot establish a match.
- `check` lists every problem in `board.json`. It requires a brief and verifies local files exist.
- `list` prints every board, grouped by workspace, with its link and folder. `list .` prints only this project's boards, with their titles, from every worktree.
- `forget` takes a board off the server's list and leaves its files. `stop` stops every workspace's server, so run it only when the user asks.

The board opens with every option as large as the window allows. An option with one round showing is a tile, and tiles sit side by side. One with several rounds takes a row of its own.

The board redraws when `board.json` changes. Loaded frames reload when their page or an asset changes. Each page is available at `f/<src>` under the board link. Send the link for the user to open. Previews load in their tab. The hub never starts a browser.

## Run details

Click the activity icon (**Run details**) next to **Full pages** to see total time, skills invoked, agents launched, tools run and reported issues. **Details** lists the runs newest first with the previews and round numbers each covered. All previews from one run share its time and usage. New rounds join the total after their report is saved. A cut or hidden preview remains in the history.

A link ending in `#behind` opens the board report. A link ending in `#01/2/behind` also focuses option 01, round 2.

1. Keep the timestamp from `start` as T.
2. Register each preview as soon as it is ready. Save the exact references printed by `add` or `round`.
3. Use `finish` once for those references. It adds Mach, Mach CLI and manifest validation. Include other tools, skills and measured usage in optional JSON. For example, when you applied a brand's layout guidance:

```sh
node "$M" finish "$D" 01/2,05/1 --start "$T" --data '{"skills":["Studio Design / Layout"]}'
```

Older scripts can still call `start` without arguments for just the timestamp and `report` with explicit data.

Use short names. Report only what happened in this run.

- `skills` lists each workflow you ran as `Skill / Workflow`. The panel groups these under one skill name. Use the skill name alone when the workflow is unknown or unnamed. Leave out references you only read. Older reports keep their `guides` on disk.
- `agents` names separate agents you launched. Use `[]` when you ran solo. Omit unknown assignments. Reading a reviewer guide does not launch an agent.
- `tools` names the commands or connectors you ran. Only the legacy `report` command requires it.
- Record checks in `passed`, `failed` and `skipped`. Leave out prompts, chat logs and secrets.

Use host records for optional usage fields. Omit unknown values and prices. `model` names the main model only. Verify each delegated task’s model from its own records before appending it in `agents` as `Role · Model · Usage`. Count delegated work once. `input` includes `cached` (reused input). `output` counts generated tokens. Include `buildTokens` only with a measured input plus output count through the last preview and complete run totals.

The clock runs through the report, including waits. The first and last registrations split out preview time. The remaining time covers checks, changes and handoff. For a past run with reliable evidence, use `report`, omit `--start` and supply elapsed `firstMs`, `allMs` and `totalMs` in the data. The panel labels these times as reconstructed.

The CLI saves the report once in `board.json` under `runs` and sets each named round's `run` index. It rejects missing or previously reported rounds. Local files include these records. The shared review page and `summary` omit them.

## Many boards

The Mach logo opens the current project's index across worktrees. The index and title menu show the newest visible mock first, with the same thumbnail and link. A single revision opens at its round. A batch opens together. Cutting an option does not make the board newer.

Without a project in the URL, Mach opens the last project viewed or the one with the newest mock on a first visit. A board joins the list on `serve` or an edit while the hub is running. Deleting its folder or running `forget` takes it off the list.

To move a board into its project, `forget` it, move its folder to `<project>/.mocks/<task>`, then `serve` it there. It keeps its link. If another chat still uses the old path, leave a symlink there. Mach follows it.

## Reviewing options

Explain the core controls on first use and the rest when needed.

- Scroll or drag to pan. Pinch, or hold ⌘ and scroll, to zoom. `0` fits the board, `1` is full size, `+` and `-` step. The view fits each new option as it arrives until the reviewer pans or zooms. `0` starts that again.
- Zoom in to see motion. The nearest visible preview at least 240px wide plays until you focus another. Other local previews pause. Folded frames unload, and recent offscreen pages can stay loaded for up to ten seconds.
- Click a frame to focus it. The board selects its round and zooms in if needed. Once the frame says **Active**, scroll or use the controls inside it. Esc, or a click outside, returns to the board.
- **Must stay** under an option's name lists what the reviewer liked, saved with `hold`.
- **Cut** hides a design locally. Choose **Undo** right away or open the cut count and choose **Restore** later. Shared boards are read-only.
- For a revision, name the option and round in the same chat and describe the change.
- **+N earlier** opens that option’s history. Over 12 active rounds, earlier ungrouped open rounds fold too. Exact links open one historical round alongside current choices. Fit returns to current choices.
- **Full pages** in the bar stretches every frame to its page's whole height, so a long page shows without opening it. The board remembers it. A page from a dev server on another origin keeps its set height.
- **Open page** opens the displayed preview in a new tab. A linked build replaces the saved mock locally while the dev server is available.
- **Copy link** on a round zooms to it and copies its address, which ends in `#<id>/<round>`, such as `#05/2`. Opening that address lands on that round. Give the reviewer such a link when you point them at one round.
- **Copy link** beside a row's name zooms to that row and copies its address, which ends in `#<id>`, such as `#05`. Opening that address lands on the row's current rounds. It works on shared boards too.
- Copied links also carry the spot as `?at=05/2`, so it survives a shared host's sign-in, which drops the `#` part.

## Frames on a dev server

The board cannot reach inside a page from another origin. Add this to the dev-server page, so Esc leaves the frame:

```html
<script>
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') parent.postMessage({ mock: 'leave' }, '*');
  });
</script>
```

A page that blocks framing, or needs a sign-in cookie, shows blank or signed out in its frame. The reviewer can press the round's **Open page ↗** to see it alone.

## Annotations in Codex

Each frame carries a name and metadata for the in-app browser's Annotate mode. An annotation on a frame arrives named like `05 Before opening, desktop, round 2`, with `option`, `round`, `size` and `src`. Match it by option ID and round, and record the comment in that round's `said`, as the board's Comment box does.

Annotate sees a frame as one surface. For a comment on one element inside a mock, the reviewer presses the round's **Open page ↗** and annotates that page. When an annotation arrives without a frame name, ask the reviewer which option it belongs to.
