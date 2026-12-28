# Review

Use the [walkthrough](walkthrough.md) when the user asks to try tasks in a browser, including `/mach review walkthrough`. When the user asks to review with feedback, start with the evidence below. For a critique or audit, stay in this session. Leave files, picks, comments and run history unchanged.

## Review with feedback

1. Match feedback to the decision, screen and round it describes. Use supplied board comments, approved support or sales feedback, session replays, or observations from research. Record the source and classify it as a customer report, observed customer behavior or team feedback. Keep identifying details out of prompts and shared artifacts.
2. Turn each distinct obstacle into a task with an observable outcome. Keep the customer's goal and any constraints that affect the result. Remove UI labels and proposed fixes from the prompt when they reveal the path. If feedback says a pricing add-on should have a checkbox, ask for an estimate that includes the add-on. Keep the proposed control in the evaluator's notes. If feedback is missing, label the task a hypothesis.
3. Use the [walkthrough](walkthrough.md) for a requested browser test. Keep each task identical across rounds and vary the buyer's goal, starting state or constraint between tasks. For a source review, trace the same steps and label any predicted behavior.
4. Compare by task, affected step and observed consequence. Link the original feedback and the walkthrough evidence. State which issues people reported, which the agents reproduced, and where the two differ. An agent observation can justify a follow-up question for a real reviewer. Give simulated preference votes no weight when recommending a design.

For supplied human sessions, identify the observed actions and participants' words before comparing with agent results. When a finding depends on what a person understood, suggest a neutral follow-up tied to that step. Ask after the participant gives their first answer. “What on this screen led you to that amount?” can clarify a quote without supplying missing information. Keep the participant's first answer and any revision.

## Review the requested task

1. Use [status](status.md) to locate the exact options and rounds. Match source, supplied images, prior feedback and picks to the same revision. Read the brief and applicable project rules.
2. Apply [UX reasoning](ux-reasoning.md). Follow arrival, the first decision, feedback, recovery and completion. Trace a relevant alternative such as returning with a draft or lacking edit access.
3. For a critique, identify what attracts attention first and whether it helps the decision. For a focused audit, use only the relevant [design guides](DESIGN.md#choose-a-guide). Check accessibility, reflow, content, interaction, theme consistency and performance where they affect this task.
4. Lead with the most consequential obstacle. For each finding give the round, affected step, evidence, impact and smallest useful change. Preserve what works. When comparing options, name the trade-off and recommend one for the stated goal. Skip composite scores.

Distinguish observations, source-based predictions and missing evidence. A submit handler alone cannot establish that people understand its result. If no blocker is supported, say so and name the remaining uncertainty. Do not claim a browser, device or assistive technology check from source alone.

Answer in chat. Save a separate report only on request. For requested changes use [iterate](iterate.md) and keep unverified feedback open.
