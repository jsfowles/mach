# Explore

Sketch until a round is kept, then polish the picks. An explicit speed wins.

Use [UX reasoning](ux-reasoning.md) to name the first useful result. Include it, the fixed facts and the open choice in the existing brief. For “onboarding” or “empty state”, start with the relevant [first-use](ux-reasoning.md#onboarding) or [empty-state](ux-reasoning.md#empty-states) decision. For a named [creative direction](DESIGN.md#creative-directions), apply it to the requested area. Keep alternatives independent wherever the question is open.

1. Match the selected brand and supplied references. Check existing project references and the short On disk list first. Reuse approved photos, fonts and artwork by path. Source missing assets once per board in assets/. Refresh only changed sources. Only create a shared token file if several previews need it. Record it with `node "$M" system "$D" system/tokens.css` if used. Flag stand-ins.
2. Make one option for a fixed direction. For open work honor the requested count or try two to four. Lead with the strongest fit. Hold facts, defaults and approved details constant.
3. Give each option a distinct choice in `--axis`. Could a visitor tell the difference with colors and labels removed? Vary the layout, main interaction or information order. For a focused study such as palette or lettering, vary only that detail. For an existing design, preserve the original ID and source in round 1 and attribute each comment with `quote`.
4. Reuse real copy, markup and native controls with one primary action. Omit invented claims. For permitted app edits on a real dev route, use `?variant=` branches without a switcher (follow prototype's `UI.md` if available). Otherwise make one responsive HTML file per option for all sizes. For multiple options, share a foundation, but write only the parts option 01 needs before adding 01. Grow it with later options. Start from an earlier board's foundation in this project when one fits. Link common CSS for type, resets and controls, and share scripts only for identical behavior. Keep composition and motion specific to each direction. Leave published dependencies intact.

For a journey or a screen with named states, reserve [flow positions](flow.md) first. Use separate frame IDs in place of comparison groups on that flow.

Design for the starting view first. Keep the HTML responsive. Save detailed mobile polish for the selected design. Name every option with `plan` before writing the first, even a single one, so the board shows a skeleton for each one still to come. Send the board link then. Give all alternatives in one comparison the same `--group "$T"` using this run's start time. Use a fresh group for each separate comparison.

```sh
node "$M" plan "$D" 01 "In the chair" "Lead with the owner at work" 02 "Before opening" "Lead with the empty salon"
node "$M" add "$D" 01 --group "$T" --name "In the chair" --axis "Lead with the owner at work" --src 01.html
```

## Get each option up fast

Writing is nearly all of the wait, and nothing shows until a command ends. Keep each command small.

1. **One option per command.** Write the file and `add` it together, then start the next. Never write two options in one command.
2. **First pass: the view that shows the idea.** Use real copy, type, color and assets, so it can be judged. For a motion or interaction study, that includes the motion or interaction. Leave out secondary states, menus and extra data.
3. **Decide the options in `plan`.** Work out the details of each one when you reach it.
4. **Fill in after every option is up.** Edit the same files to add what the brief still needs, such as keyboard access and other states. The board reloads them. Each option reads **First pass, not finished yet** until `finish`, so run it only when they are done.

```sh
cat > "$D/02.html" <<'EOF'
...
EOF
node "$M" add "$D" 02 --group "$T" --name "Before opening" --axis "Lead with the empty salon" --src 02.html
```

[Finish the batch](../SKILL.md#finish-a-batch).
