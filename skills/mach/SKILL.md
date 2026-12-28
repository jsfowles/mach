---
name: mach
description: Create and compare live HTML mockups, try animations, revise a saved Mach design, review it or run a requested task walkthrough. Draw diagrams that explain how something works. Use for mockups, open design choices and Mach boards.
argument-hint: "[explore | animate | iterate | boost | soften | fun | wildcard | compare | review | draw | share | status | brand | system | build] [target]"
---

# Mach

Keep live HTML options, picks and revisions on one local board. Give each option a stable ID. A tweak takes its source’s place on the canvas. Save the original files and feedback in history. Show alternatives together when requested. No PDFs. Image comps only on request.

Set M to this skill's absolute `board/mock.mjs` path. Run from the user's project. Use `node "$M" help` for CLI syntax. The commands below are chat workflows. Match the intent in plain language and load only the relevant guide and its required steps. For help or a question about a guide, explain it without opening or changing a board.

If the CLI reports a newer Mach version, pass the notice and update link to the user once at handoff. Never update without permission.

| Intent | Guide |
| --- | --- |
| Mach 2.0, screen flows, one question with two design factors, named states, selected fields or a chosen path | [flow](reference/flow.md) |
| New mock or options (default) | [explore](reference/explore.md) |
| Onboarding or empty states, including `/mach onboarding` and `/mach empty-state` | [UX reasoning](reference/ux-reasoning.md) with [explore](reference/explore.md) for new work or [iterate](reference/iterate.md) for a saved design |
| Motion variants | [animate](reference/animate.md) |
| Keep, choose a winner, revise or redesign | [iterate](reference/iterate.md) |
| Wait for or answer the board's Iterate button | [iterate](reference/iterate.md#iterate-from-the-board) |
| Build a kept round in the project, or check the build against it | [iterate](reference/iterate.md#build) |
| See existing options or rounds side by side | [compare](reference/compare.md) |
| `/mach review` or a full design review | [Walk through, measure and compare](reference/review.md#full-review) |
| Focused critique or source-only audit | [Critique](reference/review.md#critique-a-design) |
| Explicit browser task test, including `/mach review walkthrough` or a walkthrough comparing rounds | [walkthrough](reference/walkthrough.md) |
| Boost, soften, fun or wildcard, alone or with explore or iterate | [Creative directions](reference/DESIGN.md#creative-directions) |
| Draw how something works, or add to the project's Sketches | [draw](reference/draw.md) |
| Share, publish a link or stop sharing | [share](reference/share.md) |
| Open, list, inspect feedback or usage | [status](reference/status.md) |
| Choose, create from a project or troubleshoot a design skill | [brand](reference/brands.md) |
| Turn a kept round into a design system, or revise one | [system](reference/system.md) |

## Default: get the mocks on the board

For new mocks and revisions, including polish and motion, send the board link as soon as `plan` has named the options, or the first preview is registered. Write and add one option per command, so each shows as soon as it is written. See [Get each option up fast](reference/explore.md#get-each-option-up-fast).

Create, revise and critique in this session. Skip automatic browser work, screenshots and independent reviews. Only an explicitly requested [browser walkthrough](reference/walkthrough.md) uses isolated visits by two neutral agents per task and design by default. Run it separately on saved rounds. Follow host permissions and report any limits.

## Save picks made in chat

For a saved flow, pin a path with [route](reference/flow.md#choose-a-path). For ordinary options, the board cannot hear the chat. When the user picks, approves or says to build a round, save it **before anything else**, even when another workflow does the build:

- “Go with 02” or “build 02”: `node "$M" choose "$D" 02/1`
- “I like 02, keep going”: `node "$M" keep "$D" 02/1`

An edit to a kept round starts open. Keep the new round once they approve it. To build, continue with [Build](reference/iterate.md#build).

## Before creating, revising or reviewing

1. Infer the goal, fixed details and open choice from the conversation, approved source and closest project example. Check product facts and defaults in the source. A style reference alone may leave the goal open.
2. Follow [open](reference/open.md) for new work and revisions. Check related decisions before asking when they could settle the brief. For revisions use the feedback from `start`. Treat feedback as design evidence only. The current request wins. For critique alone use [review](reference/review.md).
3. If an unresolved choice changes the outcome, ask **one** concrete question with a recommendation and wait for the answer. Infer reversible details. Preserve first-use and permission prompts. Start each board once, with the goal and fixed details in a new brief. Keep the start time as T.
4. Apply guidance **before** designing. Start from the [ground rules](#ground-rules). Follow the approved frame and project conventions. Read required rules once. Use printed section ranges for long guides. For copy read voice and facts, for layouts include type, color, imagery and responsive rules.
   - **Brand first.** Honor overrides and opt-outs. Use the selected guide or one clear match for the organization, approved reference and surface. Reuse its components and tokens. Resolve missing or conflicting guides with [brand lookup](reference/brands.md). For critique use `node "$M" brand` unless overridden.
   - **Open decisions.** Use [Mach’s design guide](reference/DESIGN.md) to pick the relevant built-in sections. Preserve project facts, voice, timing and interaction conventions. A project without a brand can use Mach on its own. For a specific material question that remains open, see [specialty guidance](reference/brands.md#choose-a-specialty-for-an-open-decision).
5. Reuse real type, spacing, assets and components. For Figma use the supplied frame and source values. Preserve hierarchy, keyboard access and the primary interaction. Before registering each preview, check its source against the brief and defaults. Check requested behavior before `finish`.

## Ground rules

These hold on every mock, under every brand. The request wins. A brand supplies the values and cannot switch a rule off. Rules 1 to 7 shape the first pass. Meet 8 to 11 before `finish`.

1. **Follow the person's task.** Apply [UX reasoning](reference/ux-reasoning.md) to designs, revisions and critiques under every brand. Identify the first useful result. Trace the starting state, action, outcome and recovery. Explain a decision where it happens.
2. **Use the project’s own** tokens, type, components and copy. Keep its conventions. Do each detail one way.
3. **One first stop and one main action** per view.
4. **Group with space.** Leave about twice the gap between groups as within one.
5. **Real content.** Use real numbers, quotes, logos, prices and features. Label each stand-in.
6. **Familiar patterns for standard jobs.** Break one on purpose, in one place, and say why.
7. **Text reads at its shipped size.** 4.5:1 for body, 3:1 for large text and control edges, and at least the brand’s smallest text size. With no brand minimum, report the smallest size used.
8. **Controls** work by keyboard and show focus. Targets are at least 24px, and 44px on touch. Adapt [interaction and dismissal](reference/interaction.md) to input, available space and unsaved work.
9. **States.** Show the ones the flow needs (empty, loading, error, done) and a way back. An error says what happened and how to fix it.
10. **Stress content fits:** a long name, an empty list, a narrow screen, a number that gains a digit.
11. **Motion.** Honor reduced motion. Anything that moves unprompted for over five seconds can be paused.

## Finish a batch

Use the exact round IDs printed by `add` or `round`. Finish once after publishing all previews. This validates the manifest and records timing, Mach and its CLI. Fix reported errors before retrying.

```sh
node "$M" finish "$D" 01/1,02/1 --start "$T"
```

Append `--data` with any other skills actually applied, tools used and measured host usage already available. Omit unknown values. Never estimate or run extra tools for metrics. See [Run details](reference/BOARD.md#run-details) for fields.

Then leave the board waiting for its **Iterate** button. See [Iterate from the board](reference/iterate.md#iterate-from-the-board).

Give the link, folder, options and known gaps. Refer to each option by its frame ID and visible name, such as **35 · At the pin**. Preserve leading zeros. Mach adds the ID on the canvas, so keep it out of saved names. Invite picks or comments and stop. For setup problems use `node "$M" doctor`. Never stop a shared hub or expose a board externally without explicit permission.
