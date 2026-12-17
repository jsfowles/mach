# Share

For a local link, use `node "$M" summary "$D"` and serve only if needed. Only enable external sharing on explicit request after explaining the full scope below. Never include brand guides, private project notes or credentials in board files. Avoid putting private data in the board even when the local-only run report omits it from shared views.

## Export a read-only copy

Use this when a reviewer needs to look without a tunnel or a running hub.

```sh
node "$M" export "$D" [out-dir]
```

The copy lands in `.mach-export` inside the board folder, or in `out-dir`. It holds the board page and the files viewers need to try each mockup. Comment history, the brief, run reports and hidden options stay on the working board. Export again to share later edits.

Any static host can serve the folder from any path. It needs HTTP, so a `file://` link will not open it. A round that loads from a dev server blocks the export until it is saved as a file. Uploading the folder anywhere is external sharing, so the rule above applies.

## Publish a link

Use this when the person asks for a shareable link or to update one. It is external sharing, so confirm the first publish of each board. Later updates to the same link need no new confirmation while the person keeps iterating.

```sh
node "$M" publish "$D"
```

Publish uploads the read-only copy from [export](#export-a-read-only-copy) and prints `Share link: https://host/b/<board>-<id>/`. Give that link. Each later run sends only changed files to the same link, usually in under a second. Changes show within about a minute. `node "$M" unpublish "$D"` takes it down.

The board's link and file list live in `.mach-share.json` in the board folder. Delete that file to get a fresh link on the next publish.

To share one version, use **Copy link** on that round in the published board. Keep the full URL, including `?at=05/2`, so hosts that preserve the query through sign-in can restore the selection. Copy from the shared board to confirm the round is in that snapshot. Label local-only links when the round is available only in the working board.

### Choose the host

Publish uses the first of these:

1. `--to https://host` on this run.
2. The host this board was published to before.
3. `.mach/share` in the project, holding one host address.
4. A host saved for the GitHub owner of the board's repo, from `target … --owner NAME`. Use it to send a team's boards to a team host without adding files to its repos.
5. The personal default from `target`.

Each host needs its store token once per machine. The person runs this in their own terminal, so the token never enters the chat:

```sh
BLOB_READ_WRITE_TOKEN=… node "$M" target https://boards.example.com [--default]
```

Add `--owner mangomint` to use the host for that owner's repos, and `--sign-in` when the host requires viewers to sign in. Publish and the Share button then say who can view the link.

Tokens are saved in `~/.mocks/share.json`, readable only by the user. Never print, copy or commit them.

### Set up your own host

A host is a Vercel project with a public Blob store and the small function in Mach's `site/vercel/functions/board.func`, routed from `/b/(.*)` to `/board?path=$1` (see `site/vercel/config.json`). The function serves files from the store as pages, which the store alone will not do. Put it on its own domain or subdomain, not on an app where people sign in: published mockups run their own scripts on that domain.

## Share through ngrok

**Anyone with the link can browse all current and future boards in that hub's workspace.** They can try the mockups, read and add comments, and turn Keep on or off. Everyone shares the same picks. Cut, Restore and editing stay local. Boards from other GitHub owners run on other hubs and stay hidden. When more than one hub runs, name a board folder after the URL, such as `share https://example.ngrok.app path/to/board`, and point the tunnel at the port it prints.

Point ngrok at the port printed by `list` and keep its original Host header. From this folder, use the exact HTTPS address ngrok gave you, without a board path.

```sh
node "$M" share https://example.ngrok.app
```

Click **Copy link** on a round to share its ngrok link, for example `https://example.ngrok.app/b/pricing/#01/2`. For the whole board, use the review link printed by `serve` or `summary`. Feedback saves to the same board and appears in other tabs within a few seconds. A mock pointing at a separate localhost app needs its own reachable URL.

Run `node "$M" unshare` to close access immediately. Restarting the hub also clears sharing. These commands leave ngrok itself running.
