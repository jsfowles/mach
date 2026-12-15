# Share

For a local link, use `node "$M" summary "$D"` and serve only if needed. Only enable external sharing on explicit request after explaining the full scope below. Never include brand guides, private project notes or credentials in board files. Avoid putting private data in the board even when the local-only run report omits it from shared views.

## Share through ngrok

**Anyone with the link can browse all current and future boards on this hub.** They can try the mockups, read and add comments, and turn Keep on or off. Everyone shares the same picks. Cut, Restore and editing stay local. Use a separate `MOCK_HOME` to isolate a project.

Point ngrok at the port printed by `list` and keep its original Host header. From this folder, use the exact HTTPS address ngrok gave you, without a board path.

```sh
node "$M" share https://example.ngrok.app
```

Click **Copy link** on a round to share its ngrok link, for example `https://example.ngrok.app/b/pricing/#01/2`. For the whole board, use the review link printed by `serve` or `summary`. Feedback saves to the same board and appears in other tabs within a few seconds. A mock pointing at a separate localhost app needs its own reachable URL.

Run `node "$M" unshare` to close access immediately. Restarting the hub also clears sharing. These commands leave ngrok itself running.
