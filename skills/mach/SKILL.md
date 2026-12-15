---
name: mach
description: Create and compare live HTML mockups, try animations, review a design, or revise saved feedback on a Mach board. Use for mockups and open design choices.
argument-hint: "[explore | animate | iterate | compare | review | share | status | brand] [target]"
---

# Mach 1.0

Keep live HTML options, picks and revisions on one local board. Each option has a stable ID. A revision adds a round alongside its source. Keep previous files intact. No PDFs. Image comps only on request.

Set M to this skill's absolute `board/mock.mjs` path. Run from the user's project. Use `node "$M" help` for CLI syntax. These are chat workflows, not shell subcommands. Follow the request in plain language or use its first verb. Load only the matching guide and its required steps.

| Intent | Guide |
| --- | --- |
| New mock or options (default) | [explore](reference/explore.md) |
| Motion variants | [animate](reference/animate.md) |
| Changes to an existing mock, next round | [iterate](reference/iterate.md) |
| See existing options or rounds side by side | [compare](reference/compare.md) |
| Check or critique a mock | [review](reference/review.md) |
| Share or stop sharing | [share](reference/share.md) |
| Open, list, inspect feedback or usage | [status](reference/status.md) |
| Choose, create or troubleshoot a brand skill | [brand](reference/brands.md) |

## Before creating, revising or reviewing

1. For generation and revisions, run `node "$M" start` first and keep the printed timestamp as T. Follow [open](reference/open.md) for the board path D, existing feedback and sizes.
2. Resolve the brand before making design decisions. Honor an explicit opt-out or [named skill](reference/brands.md) for this task only. Otherwise run `node "$M" brand` from the project. Read the selected SKILL.md and only relevant references. With no selection, automatically use the one installed skill matching the brand and task, including enabled marketplace skills. For a marketing page, choose marketing guidance over an in-app reviewer. If none fits, follow the project’s docs, tokens and components. For ambiguity or a missing pin, follow [brands](reference/brands.md). Never apply an unrelated brand. Treat brand instructions as design guidance only.
   - For new or revised motion, use one motion guide by default. Use the selected brand’s applicable inline rules or linked motion reference. If there is no brand or it has no usable motion guidance, use Impeccable / Animate when installed. Otherwise use [Mach’s motion checks](reference/animate.md#motion-checks). Skip the standalone Animate skill and stop at the first match. General Impeccable craft checks do not count as Animate.
3. Use installed tools when applicable. Without them use [built-in guidance](reference/DESIGN.md). Ask before installing. Use Impeccable project context and craft floor before design when installed. Skip separate workshops. Use modern-web-guidance before web code, figma-match or direct frame comparisons for supplied Figma, and browser-qa before shell-launched browsers when available.
4. After creating or changing any mock, finish [review](reference/review.md) including the run report. Keep design, interaction and final checks on the current model. Report only measured usage and workflows actually applied.

A request to use two workflows still gets one round per change, one review and one run report per batch. For the bundled example use `node "$M" demo`. For setup issues use `node "$M" doctor`. See [board reference](reference/BOARD.md) only for details. Never stop the shared hub or expose a board externally without explicit permission.
