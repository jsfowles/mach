# Explore

Sketch until a round is kept, then polish the picks. An explicit speed wins.

1. Match the selected brand and supplied references. Check existing project references and the short On disk list first. Reuse approved photos, fonts and artwork by path. Source missing assets once per board in assets/. Refresh only changed sources. Only create a shared token file if several previews need it. Record it with `node "$M" system "$D" system/tokens.css` if used. Flag stand-ins.
2. Make one option for a fixed direction. For open work honor the requested count or try two to four. Lead with the strongest fit. Hold facts, defaults and approved details constant.
3. Give each option a distinct choice in `--axis`. Could a visitor tell the difference with colors and labels removed? Vary the layout, main interaction or information order. For a focused study such as palette or lettering, vary only that detail. For an existing design, preserve the original ID and source in round 1 and attribute each comment with `quote`.
4. Reuse real copy, markup and native controls with one primary action. Omit invented claims. For permitted app edits on a real dev route, use `?variant=` branches without a switcher (follow prototype's `UI.md` if available). Otherwise make one responsive HTML file per option for all sizes. For multiple options, build the shared foundation once with the first option. Link common CSS for type, resets and controls, and share scripts only for identical behavior. Keep composition and motion specific to each direction. Leave published dependencies intact.

Design for the starting view first. Keep the HTML responsive. Save detailed mobile polish for the selected design. For two or more options, name them all with `plan` before writing the first, so the board shows a skeleton for each one still to come. Send the board link then. Run `add` as soon as each option is ready, before writing the next. Give all alternatives in one comparison the same `--group "$T"` using this run's start time. Use a fresh group for each separate comparison.

```sh
node "$M" plan "$D" 01 "In the chair" "Lead with the owner at work" 02 "Before opening" "Lead with the empty salon"
node "$M" add "$D" 01 --group "$T" --name "In the chair" --axis "Lead with the owner at work" --src 01.html
```

[Finish the batch](../SKILL.md#finish-a-batch).
