# Review

## Choose the smallest check

1. Name the decision and what would prove it. Identify the exact round, affected states and viewport sizes. Honor requested checks and host permissions.
2. Reuse observations, captures and measurements for the same rendered revision, state, viewport and test conditions. After a revision, keep evidence for unaffected parts and use earlier evidence of changed states as the baseline.
3. If existing evidence answers the question and covers the requested checks, report it and stop. Otherwise choose the smallest check below that can close the gap.

| Request | Check |
| --- | --- |
| Specific issue or revision | Use [critique](#critique-a-design) with the available evidence. If a rendered state or behavior is missing, verify the affected part in one focused browser pass when allowed. |
| Browser task or `/mach review walkthrough` | Use [walkthrough](walkthrough.md). Launch fresh neutral visitors for tasks that still need evidence or when the user requests a fresh run. |
| Compare designs | [Compare matching evidence](compare.md). Use [one blind comparison](#4-compare-blind) when asked, with fresh neutral reviewers. |
| Whole flow or explicit full review | [Walk through the task and critique the rendered states](#full-review). Measure suspected issues. Render and compare an alternative when requested or when an unresolved trade-off could materially change the recommendation. |

**Before another pass**, name the unanswered question and what observable result would change the decision. Run only the check that could provide that result. If the decision is settled, stop. If the remaining evidence is unavailable, report the gap. Carry the decision and its evidence into follow-ups.

## Full review

### Set the test

- Use [status](status.md) to identify the exact rounds, routes, sample data and supported sizes. Record the initial state and any revision that changes during the run. Use a stable copy if the target is changing. Follow the requested journey through arrival, action, outcome and return. Test a different starting state or constraint when it could change the outcome.
- Write an evaluator note for each task. Include the expected outcome, the exact item or behavior under review, what the initial evidence shows and what observation would prove the fix. For example, verifying a headline across sizes takes current captures of the affected headline at those sizes. An original capture can identify the report, and a local check-off can confirm that the status changed. A claim about the fix still needs the current captures.
- List the relevant states and viewport sizes before launching reviewers. Include default, interaction, completion and recovery states where the design supports them. Use [review with feedback](#review-with-feedback) to turn real reports into tasks. Label tasks without customer evidence as hypotheses.

### 1. Walk through the design

Follow [browser walkthrough](walkthrough.md). Use fresh neutral agents by default, two per task and design, with separate contexts and no earlier chat history. Withhold known complaints, expected answers, proposed fixes and other reviewers' results. Ask the visitor to name the exact thing they checked, show the evidence they used, say whether it proves the fix and identify what is missing. Have them finish the task or report where they stopped. Save the observed path and its key states.

### 2. Critique and measure the rendered states

Give a fresh reviewer the task, target sizes and captures or isolated preview. Keep earlier findings and proposed fixes out of the brief. If the walkthrough stops early, capture the remaining states separately and label how they were reached.

Start with [visual design critique](#visual-design-critique) across the screen and the individual controls. Cover all visible groups in the reviewed states, including content outside the shortest path to task success. Record draft findings before measuring. Use measurements to confirm, refine or dismiss each finding.

Check the evidence for each group at each size. Use the results to decide whether a competing design would help.

- Compare controls that serve the same purpose, even in separate groups or with different treatments. At a shared row edge or baseline, compare the visible labels and marks as well as the control outlines and hit areas. Add a guide or mark the offsets on a capture when outlines and visible content tell different stories.
- Capture the view as soon as controls become available and again after they change. In repeated rows, measure from the end of the visible content to the beginning of its control. Judge whether the space helps someone scan, preserves a column, or reserves room for a later state. Verify a claimed benefit in the relevant state and carry unresolved spacing trade-offs into the comparison.
- Measure text and icon distance to the nearest control edges and track what actually moves between states. Check clipping and overlap both on arrival and where people act. Back each judgment with a measurement or marked capture. Explain any checks you could not complete and report visible issues even when a control works.

### 3. Render a competing design

Apply the [stop rule](#choose-the-smallest-check) before building an alternative. Pick a material layout or interaction trade-off from the evidence. When several visual inconsistencies share a layout, try a layout that addresses their common cause. If one state's arrangement is justified by what happens in another, show both states. Keep the task, data and surrounding product the same. Reuse current components, styles and assets. Keep the main action and its outcome usable at the tested sizes.

If a trial changes several things, isolate a disputed choice only when learning which change helped could change the recommendation. Hold the other treatments and behavior steady. Show the state where the choice first appears and any later state that could justify it.

Use a temporary copy outside the project and saved board. Keep source rounds, picks, comments and run history intact. Keep real accounts and saved data out of the trial. Verify the alternative reaches the same observable states, then capture equivalent moments at the same viewport and scale. Record any differences that limit comparison.

### 4. Compare blind

Give two fresh neutral reviewers the same task and matched states labeled A and B. Reverse the order for the second reviewer. Withhold authorship, which design is current, picks, feedback, expected answers and earlier findings. Ask each to identify the target, explain what they could verify, and cite where each design helps or hurts the task. Include the states before and after the change so reviewers can judge what each arrangement gains or costs. If stills omit behavior needed for that judgment, use isolated visits with the same task conditions.

## Report the evidence

Lead with the most consequential issue. For each finding give the round, state, viewport, evidence, consequence and smallest useful change. Say what the checks you ran revealed, including disagreements and regressions in any alternative. Check claims against the evaluator note. Distinguish a reproduced issue, a verified fix, a status change and a missing observation.

Before sending the report, reconcile the findings from each pass. Mention each supported issue in the report or a linked findings table. Group related issues while keeping their measurements and affected states visible. If a pass disagrees with another, record the disagreement and the evidence behind the conclusion.

Report the tasks, states and sizes checked, the evidence reused and any decision-relevant gap. Use the supported passes when tools or permissions limit coverage. Label source-only findings, stills and interactive visits accurately. Give simulated preference votes no weight. Link the most useful matched captures and close only the temporary sessions or previews opened for this review.

## Review with feedback

1. Match feedback to the decision, screen and round it describes. Use supplied board comments, approved support or sales feedback, session replays, or observations from research. Record the source and classify it as a customer report, observed customer behavior or team feedback. Keep identifying details out of prompts and shared artifacts.
2. Turn each distinct obstacle into a task with an observable outcome. Keep the customer's goal and any constraints that affect the result. Remove UI labels and proposed fixes from the prompt when they reveal the path. If feedback says a pricing add-on should have a checkbox, ask for an estimate that includes the add-on. Keep the proposed control in the evaluator's notes. If feedback is missing, label the task a hypothesis.
3. Use the [walkthrough](walkthrough.md) for the browser pass. Keep each task identical across rounds and vary the buyer's goal, starting state or constraint between tasks. For a source review, trace the same steps and label any predicted behavior.
4. Compare by task, affected step and observed consequence. Link the original feedback and the walkthrough evidence. State which issues people reported, which the agents reproduced, and where the two differ. An agent observation can justify a follow-up question for a real reviewer. Give simulated preference votes no weight when recommending a design.

For supplied human sessions, identify the observed actions and participants' words before comparing with agent results. When a finding depends on what a person understood, suggest a neutral follow-up tied to that step. Ask after the participant gives their first answer. “What on this screen led you to that amount?” can clarify a quote without supplying missing information. Keep the participant's first answer and any revision.

## Critique a design

1. Use [status](status.md) to locate the exact options and rounds. Match source, supplied images, prior feedback and picks to the same revision. Read the brief and applicable project rules.
2. Apply [UX reasoning](ux-reasoning.md) to the affected part of the task. Follow the steps from the relevant starting state through the outcome. If a different starting state or recovery could change the answer, check it too.
3. Use [visual design critique](#visual-design-critique). For a focused audit, use only the relevant [design guides](DESIGN.md#choose-a-guide). Check accessibility, reflow, content, interaction and performance where they affect this task.
4. Lead with the most consequential obstacle. For each finding give the round, affected step, evidence, impact and smallest useful change. Preserve what works. When comparing options, name the trade-off and recommend one for the stated goal. Skip composite scores.

Distinguish observations, source-based predictions and missing evidence. A submit handler alone cannot establish that people understand its result. If no blocker is supported, say so and name the remaining uncertainty. Do not claim a browser, device or assistive technology check from source alone.

Answer in chat. Save a separate report only on request. For requested changes use [iterate](iterate.md) and keep unverified feedback open.

### Visual design critique

- For a full review, view the whole screen at each tested size. For a focused check, view the affected part in context. Use the product's own layout and [spacing guidance](layout.md#hierarchy-and-density) to judge grouping, density and alignment.
- At readable scale, compare repeated rows and controls side by side. Look at action placement, padding, icon balance, type, color and emphasis. Look for a consistent pattern and name any part that breaks it. Compare a component before and after interaction to see whether the pattern survives the change.
- Write each visible issue as a finding with its state, viewport, supporting capture and a reason it matters. Include clear visual issues even when the walkthrough succeeds. If a difference serves a purpose, state what it enables and whether the evidence supports that choice.
