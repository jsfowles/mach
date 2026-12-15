# Board

A board is a folder with a manifest and a local page. Its links are local by default. Only open trusted mocks and assets.

For requested ngrok sharing, follow [Share through ngrok](share.md#share-through-ngrok). Confirm the person wants anyone with the link to see all current and future boards, read and add comments, and toggle Keep. `node "$M" share https://example.ngrok.app` allows that exact HTTPS origin. Use the review link from `serve` or `summary`. **Copy link** includes the round. `unshare` closes access without stopping local boards.

## First use and recovery

- Use Node.js 22 or newer. Run `node "$M" doctor` for setup and `node "$M" demo` for the example. Run `node "$M" help` with `M` pointing to this skill's `board/mock.mjs`. The board works without Playwright. For automatic stills and `shots`, it looks for an installed Playwright or playwright-core with Chromium, including the npm npx cache. Ask before installing anything.
- If the link stops responding, run `list` and `serve <dir>`. A busy hub can block a write. Wait and retry after checking `summary`. Never overwrite pending picks. Check `~/.mocks/hub.log` for startup errors.
- A broken manifest can leave a board showing its last good version. Run `check <dir>`, correct the listed issue, then confirm the board and summary agree.

## Folder

```
.mocks/<task>/
  board.json
  system/                     tokens.css, fonts, logo, images
  01-in-the-chair.html        option 01, round 1
  01-in-the-chair-r2.html     option 01, round 2
  05-before-opening.html
```

## board.json

```json
{
  "v": 1,
  "title": "Hair salon hero",
  "brief": "Salon owner, hands busy, phone ringing. One action: book a demo.",
  "system": "system/tokens.css",
  "sizes": { "phone": [390, 844], "tablet": [820, 1180], "desktop": [1440, 900] },
  "options": [
    {
      "id": "01",
      "name": "In the chair",
      "axis": "Photo-led. The owner keeps working while the call is covered.",
      "note": "",
      "rounds": [
        { "src": "01-in-the-chair.html", "note": "First pass", "status": "cut", "said": ["I like the copy"] },
        { "src": "01-in-the-chair-r2.html", "note": "Shorter headline, copy from round 1", "status": "kept" }
      ]
    }
  ],
  "log": []
}
```

- `system`: the tokens file the mocks link to. Use the `system` command to record its path without overwriting feedback.
- `sizes`: the frames each round gets, left to right, as `[width, height]`. Each frame is a real viewport of that size. Use one small size for a component, or a taller height to show more of a page.
- `id`: a short string such as `"01"`.
- `axis`: the option's bet, in one line.
- `note`: the reviewer’s words about the whole option, in quotes, or a fault you know about. Add to it to keep earlier comments.
- `rounds`: oldest first. `src` is a file in the board folder, or a full `http://localhost…` URL for a variant on a dev server. A file can carry a query string. A round's `note` says what changed in it. Keep it to one short line: the board shows it above the round's frames and trims what does not fit.
- `status`: on a round, `open`, `kept` or `cut`. The board writes it when the reviewer presses Keep or Cut on that round. An option counts as kept when any of its rounds is kept, and as cut when every round is cut. An older board holds one `status` on the option instead: kept means its latest round and cut means every round. The first pick moves it onto the rounds.
- `said`: words about one round, as a list of quotes. Name the speaker when someone else supplied the feedback. Comments the reviewer adds on the board land here. The round's Comment button shows how many there are and opens them.
- `hidden`: true takes the option off the canvas. It stays in the file.
- `log`: the board appends each pick the reviewer makes. Leave it as it is.

## The command

Run `board/mock.mjs` from this skill. Set the path to match the installation.

```
M="<skill folder>/board/mock.mjs"
node "$M" init <dir> --title "Hair salon hero"
node "$M" serve <dir>
node "$M" brief <dir> "Salon owner, hands busy, phone ringing. One action: book a demo."
node "$M" system <dir> system/tokens.css
node "$M" add <dir> 01 --name "In the chair" --axis "Photo-led." --src 01-in-the-chair.html --note "First pass"
node "$M" round <dir> 01 --src 01-in-the-chair-r2.html --note "Shorter headline, copy from round 1"
node "$M" quote <dir> 01 "Reviewer liked the photo" --round 1
node "$M" note <dir> 01 "Fork fades into the rust background"
node "$M" keep <dir> 01 --round 2   # also cut, open. With no round, keep marks the latest round and cut or open marks every round
node "$M" hide <dir> 09        # also show
node "$M" summary <dir> [--only 01,05]
node "$M" check <dir>
node "$M" shots <dir> [--only 01,05] [--sketch] [--out DIR]
node "$M" shots <dir> --only 01 --round 1
node "$M" list
node "$M" forget <dir>
```

- `init` makes the folder, `system/` and a `board.json` with the title, the default sizes and no options.
- `serve` puts the board on the shared server and prints two links, such as `Board: http://127.0.0.1:4310/b/hair-salon-hero/` and `All boards: http://127.0.0.1:4310/`. It starts the server when none is running. That one server holds every board on the machine, so the link's port stays the same across chats. If the sandbox blocks local listening, follow its permission rules. The server's list and log live in `~/.mocks/`.
- `add`, `round`, `quote`, `note`, `brief`, `system`, `report`, `keep`, `cut`, `open`, `hide` and `show` change `board.json`. Edits share a file lock with reviewer clicks. When a running hub has a different version with the same lock, the installed CLI writes timed edits directly. Write local files before registering them. Each revision of an option needs a distinct local source. Keep shared styles and scripts unchanged unless all their rounds should change. `quote` goes to the latest round unless `--round` says otherwise.
- `summary` prints the link, brief, system path if set and every option with its rounds and quotes. Use `--only 01,05` to limit the options. Reading the summary leaves the board list unchanged.
- `check` lists every problem in `board.json`. It requires a brief and verifies local files exist.
- `shots` reports console and page errors, broken images, failed fonts and overflow on stderr. Polish adds review hints for text and touch targets. A hint needs inspection and clean output still requires a live check. Use `--only 01 --round 1` to inspect a specific uncut round of one visible option.
- `shots` needs the board served and a Playwright copy on the machine. It writes `sheet-<size>.png` per size, with the newest uncut round of each visible option side by side, and `strip.png`, the full page of each at the first size. They go in `<dir>/.shots/`, or `--out DIR`. Use `--only 01,05` to check two options. Use `--sketch` to skip the strip. Read only the paths the command prints. Older pictures can remain in the folder.
- `list` prints every board on the server with its link and folder.
- `forget` takes a board off the server's list and leaves its files. `stop` stops the server for every board, so run it only when the user asks.

The page redraws when `board.json` changes. When a page changes, or a file it loaded such as a stylesheet, frames running that page reload and the rest take a new still, so one server lasts across rounds. Each file is also served alone at `f/<src>` under the board's link. Open the link in the in-app browser in Codex or the built-in browser in Claude where the tool allows. Codex's browser blocks `file://` and picks need the server, so the board goes through the server.

The hub also takes still pictures of pages with the Playwright copy on this machine, in the browser's light or dark setting. A frame shows its still until its page runs, and while the board moves unless the reviewer has used it. Thumbnails show stills too. A round whose `src` is a dev-server URL or has a `?` or `#` gets no still, so its frame holds its page, and so does a frame whose still fails, until its page changes. Boards still work without a Playwright copy. `MOCK_STILLS=off` in the hub's environment turns stills off.

## Run details

Click the activity icon (**Run details**) next to **Full pages** to see total time, skills invoked, agents launched, tools run and reported issues. **Details** lists the runs newest first with the previews and round numbers each covered. All previews from one run share its time and usage. New rounds join the total after their report is saved. A cut or hidden preview remains in the history.

A link ending in `#behind` opens the board report. A link ending in `#01/2/behind` also focuses option 01, round 2.

1. Run `node "$M" start` before discovery for each new batch of work. Save its printed timestamp as T. It leaves board files unchanged and may cache the daily update check in the Mach home directory.
2. Register each working preview as soon as you can. `add` and `round` timestamp registration in `addedAt`. This measures when a preview is available on the board. Browser loading happens separately.
3. After checking the work, run `report` once with the exact option/round pairs from this batch. Use the saved timestamp even if the shell has changed.

```sh
node "$M" report "$D" 01/2,05/1 --start "$T" --data '{"skills":["Mach","Impeccable / Layout","Impeccable / Animate"],"agents":["Motion reviewer"],"tools":["Playwright"],"passed":["Phone and desktop"],"skipped":["Tablet interactions"]}'
```

Use short names. Report only what happened in this run.

- `skills` lists each workflow you ran as `Skill / Workflow`. The panel groups these under one skill name. Use the skill name alone when the workflow is unknown or unnamed. Leave out references you only read. Older reports keep their `guides` on disk.
- `agents` names separate agents you launched. Use `[]` when you ran solo. Omit unknown assignments. Reading a reviewer guide does not launch an agent.
- `tools` (required) names the commands, connectors or browser tools you ran.
- Record checks in `passed`, `failed` and `skipped`. Leave out prompts, chat logs and secrets.

Use host records for optional usage fields. Omit unknown values and prices. `model` names the main model only. Verify each delegated task’s model from its own records before appending it in `agents` as `Role · Model · Usage`. Count delegated work once. `input` includes `cached` (reused input). `output` counts generated tokens. Include `buildTokens` only with a measured input plus output count through the last preview and complete run totals.

The clock runs through the report, including waits. The first and last registrations split out preview time. The remaining time covers checks, changes and handoff. For a past run with reliable evidence, omit `--start` and supply elapsed `firstMs`, `allMs` and `totalMs` in the data. The panel labels these times as reconstructed.

The CLI saves the report once in `board.json` under `runs` and sets each named round's `run` index. It rejects missing or previously reported rounds. Local files include these records. The shared review page and `summary` omit them.

## Many boards

The home link lists every board, grouped by repo, each with a picture of its leading option. A board's title is a button that opens a menu of every board, this repo's first, with a link back to home. A dot and the word New mark a board that changed since the reviewer last opened it. A board joins the list on `serve` or an edit while the hub is running, and leaves when its folder is deleted or `forget` runs.

## Reviewing options

Explain the core controls on first use and the rest when needed.

- Scroll or drag to pan. Pinch, or hold ⌘ and scroll, to zoom. `0` fits the board, `1` is full size, `+` and `-` step. The view fits each new option as it arrives until the reviewer pans or zooms. `0` starts that again.
- A frame runs its page while it is open, or on screen, at least 240px wide and among the six nearest the middle. Fewer run at once when their pages use WebGL, to keep them from going blank. Other frames show a still picture of their page, except one the reviewer has used, which keeps its paused page with their scroll and input while there is room. While the board moves, every frame the reviewer hasn't used shows its still too, so a big board stays fast. Zoom in to see the motion.
- Click a frame to focus it. The board selects its round and zooms in if needed. Once the frame says **Active**, scroll or use the controls inside it. Esc, or a click outside, returns to the board.
- Each option is a row. Each round has a panel with the configured frames, by default phone, tablet and desktop. The newest round is on the right.
- **Keep** and **Cut** sit on every round and save to `board.json`. Pressing Keep again returns the round to open.
- A cut round leaves the canvas at once. Press **Undo** within a few seconds to restore its previous pick. The bar counts kept, open and cut rounds. Pressing the cut count shows the cut rounds again, each with **Restore**. An option whose rounds are all cut leaves the canvas too.
- A board with more than 12 rounds on the canvas folds each option down to its kept rounds and its newest round. **+N earlier** on the option opens the rest.
- **Comment** on a round opens a box for feedback on that round. Switching rounds keeps drafts separate while the page stays open. Submitted comments save to the round’s `said`. Ask for “next round” in chat when feedback is complete.
- **Full pages** in the bar stretches every frame to its page's whole height, so a long page shows without opening it. The board remembers it. A page from a dev server on another origin keeps its set height.
- A round's frames set its width. Zoomed out, its header shows only **Round N** and **Keep** / **Cut**. **Comment**, **Open page** and **Copy link** come back as the reviewer zooms in. **Open page** and **Copy link** show on the round the reviewer points at or picks.
- **Open page ↗** on a round opens that round's file alone in a new tab.
- **Copy link** on a round zooms to it and copies its address, which ends in `#<id>/<round>`, such as `#05/2`. Opening that address lands on that round. Give the reviewer such a link when you point them at one round.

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
