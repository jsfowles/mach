# Review

Run all four passes for `/mach review` or a requested full review. A request for `/mach review walkthrough` or a browser task test alone uses [walkthrough](walkthrough.md). A focused critique or source-only request uses [critique](#critique-a-design). Honor the requested scope and host permissions.

## Full review

### Set the test

- Use [status](status.md) to identify the exact rounds, routes, sample data and supported sizes. Record the initial state and any revision that changes during the run. Use a stable copy if the target is changing. Follow the requested journey through arrival, action, outcome and return. Test a different starting state or constraint when it could change the outcome.
- Write an evaluator note for each task. Include the expected outcome, the exact item or behavior under review, what the initial evidence shows and what observation would prove the fix. For example, verifying a headline across sizes takes current captures of the affected headline at those sizes. An original capture can identify the report, and a local check-off can confirm that the status changed. A claim about the fix still needs the current captures.
- List the relevant states and viewport sizes before launching reviewers. Include default, interaction, completion and recovery states where the design supports them. Use [review with feedback](#review-with-feedback) to turn real reports into tasks. Label tasks without customer evidence as hypotheses.

### 1. Walk through the design

Follow [browser walkthrough](walkthrough.md). Use fresh neutral agents by default, two per task and design, with separate contexts and no earlier chat history. Withhold known complaints, expected answers, proposed fixes and other reviewers' results. Ask the visitor to name the exact thing they checked, show the evidence they used, say whether it proves the fix and identify what is missing. Have them finish the task or report where they stopped. Save the observed path and its key states.

### 2. Measure the rendered states

Give a fresh reviewer the task, target sizes and captures or isolated preview. Ask them to inspect each selected state independently, then compare equivalent elements across states. Keep earlier findings and proposed fixes out of the brief. Use rendered measurements where available.

- Compare shared edges, baselines, gaps and control positions. Zoom into control interiors for text, icons, padding and borders.
- Check what is visible at the starting scroll position, what gets clipped or covered, and which controls or content move after an action. Distinguish an inaccessible action from one that needs scrolling.
- For each issue, record the state, viewport, measurement or capture and what it costs the visitor. Record deliberate space or alignment that helps the task too. Judge the gaps again against the competing design.

### 3. Render a competing design

Use the same task, data, states and surrounding product. Pick one material layout or interaction assumption to challenge. Reuse the current components, styles and assets. Render a working alternative that changes how the task is organized or completed. Keep the main action and its outcome usable at the tested sizes.

Use a temporary copy outside the project and saved board. Keep source rounds, picks, comments and run history intact. Keep real accounts and saved data out of the trial. Verify the alternative reaches the same observable states, then capture equivalent moments at the same viewport and scale. Record any differences that limit comparison.

### 4. Compare blind

Give two fresh neutral reviewers the same task and matched states labeled A and B. Reverse the order for the second reviewer. Withhold authorship, which design is current, picks, feedback, expected answers and earlier findings. Ask each to identify the target in the interface, explain what they could verify, and cite where each design helps or hurts the task. If the decision depends on behavior the captures cannot show, use isolated visits with the same task conditions.

### Report the evidence

Lead with the most consequential issue. For each finding give the round, state, viewport, evidence, consequence and smallest useful change. Say what the walkthrough, geometry and comparison each revealed, including disagreements and regressions in the alternative. Check claims against the evaluator note. Distinguish a reproduced issue, a verified fix, a status change and a missing observation.

Report which tasks, states, sizes and passes ran and why any were unavailable. Use the supported passes when tools or permissions limit coverage. Label source-only findings, stills and interactive visits accurately. Give simulated preference votes no weight. Link the most useful matched captures and close only the temporary sessions or previews opened for this review.

## Review with feedback

1. Match feedback to the decision, screen and round it describes. Use supplied board comments, approved support or sales feedback, session replays, or observations from research. Record the source and classify it as a customer report, observed customer behavior or team feedback. Keep identifying details out of prompts and shared artifacts.
2. Turn each distinct obstacle into a task with an observable outcome. Keep the customer's goal and any constraints that affect the result. Remove UI labels and proposed fixes from the prompt when they reveal the path. If feedback says a pricing add-on should have a checkbox, ask for an estimate that includes the add-on. Keep the proposed control in the evaluator's notes. If feedback is missing, label the task a hypothesis.
3. Use the [walkthrough](walkthrough.md) for the browser pass. Keep each task identical across rounds and vary the buyer's goal, starting state or constraint between tasks. For a source review, trace the same steps and label any predicted behavior.
4. Compare by task, affected step and observed consequence. Link the original feedback and the walkthrough evidence. State which issues people reported, which the agents reproduced, and where the two differ. An agent observation can justify a follow-up question for a real reviewer. Give simulated preference votes no weight when recommending a design.

For supplied human sessions, identify the observed actions and participants' words before comparing with agent results. When a finding depends on what a person understood, suggest a neutral follow-up tied to that step. Ask after the participant gives their first answer. “What on this screen led you to that amount?” can clarify a quote without supplying missing information. Keep the participant's first answer and any revision.

## Critique a design

1. Use [status](status.md) to locate the exact options and rounds. Match source, supplied images, prior feedback and picks to the same revision. Read the brief and applicable project rules.
2. Apply [UX reasoning](ux-reasoning.md). Follow arrival, the first decision, feedback, recovery and completion. Trace a relevant alternative such as returning with a draft or lacking edit access.
3. For a critique, identify what attracts attention first and whether it helps the decision. For a focused audit, use only the relevant [design guides](DESIGN.md#choose-a-guide). Check accessibility, reflow, content, interaction, theme consistency and performance where they affect this task.
4. Lead with the most consequential obstacle. For each finding give the round, affected step, evidence, impact and smallest useful change. Preserve what works. When comparing options, name the trade-off and recommend one for the stated goal. Skip composite scores.

Distinguish observations, source-based predictions and missing evidence. A submit handler alone cannot establish that people understand its result. If no blocker is supported, say so and name the remaining uncertainty. Do not claim a browser, device or assistive technology check from source alone.

Answer in chat. Save a separate report only on request. For requested changes use [iterate](iterate.md) and keep unverified feedback open.
