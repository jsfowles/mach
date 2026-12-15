# Review

For a review request alone, use [status](status.md) to locate the board. Inspect the requested rounds without editing files, picks or run history. Send any screenshot output to a temporary folder with `--out`. Return findings by option, round and size. Apply fixes, notes and reports below only during creation or authorized revision.

Require `node "$M" check "$D"` to pass. It validates the manifest. For boards, open each changed frame at each configured size in a browser. Check console and page errors, images and fonts. Test changed interactions from the board and watch motion live. A successful screenshot alone cannot verify these.

- **Both speeds** require inspecting every output image and investigating any warnings. Fix clipping, overlaps, unintended gaps and broken images. Recheck fixes.
- **Sketch** with `node "$M" shots "$D" --sketch` for a sheet per size.
- **Polish** with `node "$M" shots "$D"` for sheets and a full-page strip at the first size. Check system values, icons, 4.5:1 text contrast, 44px phone targets and the selected guide’s rules. Work from comments. For critique or polish without feedback, evaluate the strongest kept option against the brand’s criteria, using DESIGN.md for gaps. Only when Impeccable is the design guide, use its Refuse list and critique rubric. Fix in-scope findings.

Use the preflight result. With Chromium but no hub, append `--local` to shots for local HTML. Check the offline comparison too. File URLs can block modules, fetch and fonts. Report any missing coverage. With Chromium blocked, skip shots and use another available browser for the same checks. Reuse existing checks before writing task-specific tests. Do not recreate browser tooling.

For a local mock with a safe interaction, add `--steps '[{"click":"button"},{"expect":"Done"}]'` to shots. Use a unique selector and exact visible result. Each size starts fresh after its screenshot. Keep checking the board itself and any motion.

Append `--only 01,03` for isolated revisions. Shots default to the newest uncut round per visible option. Use `--only 01 --round 2` for an earlier uncut round. Check every affected round after shared edits. Without shots, inspect live frames per DESIGN.md. Without a browser, mark visual and interaction checks unverified.

For newly authored rounds, save every unresolved fault on the reviewed frames, including inherited issues outside the edit scope. Use `node "$M" note "$D" 01 "Round 2, phone: …"` once per new finding. Confirm each is in `summary` and report which tools and sizes you checked.

For generated or revised rounds, report the new rounds together. Replace the example IDs and evidence. Name each workflow you ran as `Skill / Workflow` (e.g. `Impeccable / Layout`). Use the skill name alone when it has no named workflow. Omit reading lists. List agents and tools separately. Record checks passed, failed or skipped. Verify models and tokens per agent. See [Run details](BOARD.md#run-details) for fields.

```sh
node "$M" report "$D" 01/1,02/1 --start "$T" --data '{"skills":["Mach"],"agents":[],"tools":["Playwright"],"passed":["All three sizes"]}'
```

Give the link, absolute folder, each ID and tradeoff, recommendation, asset gaps and faults. Explain how to respond once. Click a frame to focus it, Esc to leave, 0 to fit. Name a tested action if there is one. Keep, Cut or Comment on the round, then say “next round” or name IDs in chat. Wait for feedback.
