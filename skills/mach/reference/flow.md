# Mach 2.0 flows

Use the host’s typed or dictated request. Work in the project’s existing `.mocks` folder with this skill’s `board/mock.mjs`. Ordinary quick options still use [explore](explore.md). Opt in for flows, named states or explicit Mach 2.0 requests. Preserve existing boards. Only map earlier options when their identities are known.

In **All frames**, read each flow from left to right. Each design has its own row. Give consecutive steps the same `section` to keep them together. Start a new section when the task changes. **Compare** puts the alternatives for one screen side by side when they fit.

On a board with a walkthrough and standalone options, use the walkthrough’s **Keep** or **Cut** to pick the whole direction. Its steps still take individual comments. The **Original concepts** section keeps each concept’s own rounds and picks.

## Resolve the request

- **Show Home in all three.** Run `node "$M" compare "$D" home`. Send the link. If it returns a fragment, use `serve` for the base URL. Show an older revision at `#ID/N`. Showing or comparing creates zero pages. **Compare** counts choices for the selected screen. **Chosen path** counts the exact pinned revisions. **All frames** restores board totals and counts each grouped walkthrough once.
- **Change this one.** Use the exact target from Iterate or `node "$M" locate "$D" "Home" --direction drawer`. Add `--state Reserved` when needed. A frame ID, pinned revision or local board link also works. A direction link targets the current revision in that direction. A Chosen path link targets the exact pin. For a link to a screen, use the named direction or ask which frame when ambiguous. Never infer the target from another tab. For context read `summary "$D" --local --refs ID/N`.
- **Try two more ways.** Add directions beside the selected frame. Keep the source visible.
- **Add confirmation after checkout.** Insert a step after checkout. Render only requested positions.
- **Choose a path.** Pin the stated direction and exceptions. A pick for one frame stays local to that frame.

## Reserve before rendering

Read [open](open.md) to find the project’s board folder. Save a small JSON file beside the board. Order the steps and directions as they should appear. Each step is a screen or a named state. For a long board, give consecutive steps the same optional `"section"` label, such as `"Leave feedback"`. Use unique stable IDs of up to 16 letters, digits, hyphens or underscores, beginning with a letter or digit.

```json
{
  "directions": [{"id":"drawer","name":"Drawer"},{"id":"page","name":"Full page"}],
  "steps": [
    {"id":"home","name":"Home","frames":{"drawer":"hd","page":"hp"}},
    {"id":"checkout","name":"Checkout","frames":{"drawer":"cd","page":"cp"}}
  ]
}
```

```sh
node "$M" start "$D" --title "Checkout" --brief "Compare layouts across checkout" --view desktop --flow flow.json
node "$M" add "$D" hd --name "Home · Drawer" --axis "Open in context" --src hd.html
node "$M" flow "$D"
```

Send the board link printed by `start` before writing HTML. On a saved board, use `flow "$D" FILE` to reserve positions and `flow "$D"` to see what is missing. Use one option ID per frame and one revision per edit. Reorder the arrays to rearrange the board while keeping the assignments. An optional `plan` can announce up to eight pending frames at a time. Skip comparison groups on flow frames.

For `flow "$D" FILE --beside hd`, FILE holds an array like `[{"id":"sheet","name":"Sheet","frame":"hs"},{"id":"panel","name":"Panel","frame":"hn"}]`. For `flow "$D" FILE --after checkout`, use a step object like `{"id":"done","name":"Confirmation","frames":{"drawer":"dd","page":"dp"}}`. Omit unrequested directions from an individual step. Existing links, feedback and picks stay with their IDs.

## Review existing rounds

For a read-only copy of an older board, pass `export "$D" OUT --flow FILE`. Use the same layout, with an exact source reference such as `"drawer":"05/2"` in each frame position. Map each visible round once. An archived, hidden, cut or unavailable round needs a different selection. The export preserves the preview URL and pick status. Other rounds remain on their original board.

The export follows relative HTML resources, CSS URLs and module imports. For files loaded from computed URLs, list their board-relative paths in `"assets"` at the top of the map. Open the exported folder over HTTP and check the requested screens and interactions.

## Change text

Declare a text leaf such as `<p data-part="event" data-field="time">Doors at 6:30 pm</p>`. Place both keys on the same element. Use a unique pair per instance. Each key starts with a letter and has up to 48 letters, digits, hyphens or underscores. Click the text in an active preview, then **Iterate**. Option-click selects a button’s text without triggering its action. For an unmarked page or layout change, copy with `start "$D" --from hd/1`, edit the draft and register it with `round "$D" hd --from hd/1 --expect hd/1 --src hd-r2.html`.

To reuse a template, write a recipe like `{"template":"event.html","frames":["hd","cd"],"directions":{"drawer":{"event.time":"Doors at 6:30 pm"}},"states":{"Reserved":{"event.time":"Doors at 6:45 pm"}}}`. A step with `"state":"Reserved"` takes that override last. Run `node "$M" compose "$D" "$D/.recipe.json"` on empty positions. Keep dependent scripts, styles and assets versioned or inline. Mach snapshots the HTML. External assets continue to load by their saved URLs.

```sh
node "$M" fields "$D" hd/1 event.time
node "$M" field "$D" hd/1 event.time "Doors at 6:45 pm"
node "$M" undo "$D" hd/2
```

Use `field` directly for text edits. Skip `start --from` here because it reserves the same draft filename. Each write returns new references. For an explicit shared edit, append `--refs cd/1` to `field` or `undo` with the other exact revisions in the same direction and template version. On conflict, preserve drafts and resolve the current selection again. Follow [Iterate](iterate.md#iterate-from-the-board) for a request sent by the board. Finish only the revisions actually created.

When the request compares two factors on one surface, set `"presentation":"comparison"` at the top of the flow file. Name one factor on each step or state and the other on each direction. Use the same template and compose the four combinations. Share the whole board so both factors stay visible on every card. Screen and direction links still resolve within the board. Give your pick and reason separately. Use Keep to record a tentative preference and confirm the exact revision with `locate` before building. Read `summary "$D" --decisions` and carry confirmed requirements into the handoff with `hold`. Use the default presentation for a journey across multiple screens.

## Choose a path

```sh
node "$M" route "$D" drawer --except checkout=page
node "$M" route "$D"
node "$M" handoff "$D" --route --scope "Home through checkout"
```

Use `route` with a direction only when the person chooses. With no direction it only reads the pinned path. Later edits leave pins intact. A missing frame stays unresolved until a new choice. Use **Chosen path** to review. Write the handoff only for a requested build, with applicable `--rules`. Check each revision and next step. Call out unresolved steps before implementing them.

For a branch, add `"actions":[{"name":"Retry","step":"send"},{"name":"Cancel","step":"draft"}]` to the relevant step. The handoff keeps those destinations when the board order changes. A step with no `actions` follows the board order. Use `"actions":[]` for an explicit end.
