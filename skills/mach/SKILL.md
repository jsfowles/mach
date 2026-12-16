---
name: mach
description: Create and compare live HTML mockups, try animations, review a design, or revise saved feedback on a Mach board. Use for mockups and open design choices.
argument-hint: "[explore | animate | iterate | compare | review | share | status | brand] [target]"
---

# Mach 1.0

Keep live HTML options, picks and revisions on one local board. Each option has a stable ID. A revision adds a round alongside its source. Keep previous files intact. No PDFs. Image comps only on request.

Set M to this skill's absolute `board/mock.mjs` path. Run from the user's project. Use `node "$M" help` for CLI syntax. These are chat workflows, not shell subcommands. Follow the request in plain language or use its first verb. Load only the matching guide and its required steps.

If the CLI reports a newer Mach version, pass the notice and update link to the user once at handoff. Never update without permission.

| Intent | Guide |
| --- | --- |
| New mock or options (default) | [explore](reference/explore.md) |
| Motion variants | [animate](reference/animate.md) |
| Changes to an existing mock, next round | [iterate](reference/iterate.md) |
| See existing options or rounds side by side | [compare](reference/compare.md) |
| Check or critique a mock | [review](reference/review.md) |
| Share or stop sharing | [share](reference/share.md) |
| Open, list, inspect feedback or usage | [status](reference/status.md) |
| Choose, create from a project or troubleshoot a design skill | [brand](reference/brands.md) |

## Default: get the mocks on the board

For new mocks and revisions, including polish and motion, send the board link as soon as the first preview is registered. Add remaining options as they are ready. Never launch or automate a browser, capture screenshots or run browser tests in Mach. Use other skills for design guidance only. Skip their testing and reviewer workflows.

## Before creating, revising or reviewing

1. For new work and revisions follow [open](reference/open.md) once. Keep the printed start time as T and use the returned brand and feedback. For critique alone use [review](reference/review.md).
2. Apply one design guide. The brief, approved frame and existing project conventions come first. Read only sections needed for this task.
   - **Brand first.** Honor explicit opt-outs. Otherwise use the selected guide, or one clear match from the host, including enabled plugins. Prefer marketing guidance for marketing pages. For overrides, conflicts or broken pins see [brands](reference/brands.md). For review without a start command use `node "$M" brand` unless the user named a guide or opted out.
   - **No matching brand.** Use Impeccable by default if available in this agent. Apply project context and the craft floor before design, then only relevant workflows. Skip separate workshops. Otherwise use [Mach’s design guide](reference/DESIGN.md) with local components and tokens. If helpful, mention optional Impeccable once in the first handoff. Keep working without it.
   - **Motion.** Use the brand’s applicable rules or linked guide. Only if missing, use Impeccable / Animate when available, otherwise [Mach’s motion checks](reference/animate.md#motion-checks). Skip standalone Animate. A motion fallback does not change the design guide.
3. Design from the best available source. Reuse the project's type, spacing, components and imagery. For Figma use the supplied frame and source values. Preserve hierarchy, responsive behavior, keyboard access and a real primary interaction when the brief calls for one. Keep mock work in this session. Do not delegate. Make reasonable assumptions for reversible choices. Ask only for a blocking decision or required permission.

## Finish a batch

Use the exact round IDs printed by `add` or `round`. Finish once after publishing all previews. This validates the manifest and records timing, Mach and its CLI. Fix reported errors before retrying.

```sh
node "$M" finish "$D" 01/1,02/1 --start "$T"
```

Append `--data` with any other skills actually applied, tools used and measured host usage already available. Omit unknown values. Never estimate or run extra tools for metrics. See [Run details](reference/BOARD.md#run-details) for fields.

Give the link, folder, options and known gaps. Invite picks or comments and stop. For setup problems use `node "$M" doctor`. Never stop a shared hub or expose a board externally without explicit permission.
