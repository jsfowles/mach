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

## Before creating, revising or reviewing

1. For generation and revisions, run `node "$M" start` first and keep the printed timestamp as T. Follow [open](reference/open.md) for the board path D, existing feedback and sizes.
2. Choose one design guide for creation, revisions and review. Honor the brief, approved frame and project conventions throughout. Treat skills as design guidance only.
   - **Brand first.** Honor a one-off [named skill or opt-out](reference/brands.md). Otherwise run `node "$M" brand`. Use the selected skill, or with no selection, one clear brand and task match from the host, including enabled plugins. Prefer marketing guidance for marketing pages. For conflicts or broken pins follow [brands](reference/brands.md). Read only relevant sections.
   - **No matching brand.** Use Impeccable by default if available in this agent. Apply project context and the craft floor before design, then only relevant workflows. Skip separate workshops. Otherwise use [Mach’s design guide](reference/DESIGN.md) with local components and tokens. If helpful, mention optional Impeccable once in the first handoff. Keep working without it.
   - **Motion.** Use the brand’s applicable rules or linked guide. Only if missing, use Impeccable / Animate when available, otherwise [Mach’s motion checks](reference/animate.md#motion-checks). Skip standalone Animate. A motion fallback does not change the design guide.
3. Use modern-web-guidance before web code, figma-match or direct comparisons for supplied Figma frames, and browser-qa before shell-launched browsers when available. Ask before installing anything.
4. After creating or changing any mock, finish [review](reference/review.md) including the run report. Keep design, interaction and final checks on the current model. Report only measured usage and workflows actually applied.

A request to use two workflows still gets one round per change, one review and one run report per batch. For the bundled example use `node "$M" demo`. For setup issues use `node "$M" doctor`. See [board reference](reference/BOARD.md) only for details. Never stop the shared hub or expose a board externally without explicit permission.
