---
title: Review
description: Find where a design makes a task harder and check whether a revision helps.
order: 5
---

## Run a full review

> /mach review 02/3 on mobile. Can someone find the start time and tell whether they can still get a seat?

1. **Walk through the task.** Fresh neutral agents use the design and show the evidence behind their answers. For a reported fix, they identify the exact item under review and say what would prove it was fixed.
2. **Measure the layout.** Check alignment, spacing, clipping and movement across the tested states and screen sizes.
3. **Build a competing design.** Try a different layout or interaction with the same task and sample data. The alternative lives in a temporary copy.
4. **Compare blind.** Fresh reviewers see both designs under neutral labels. They explain where each helps or gets in the way, using the same states and screen sizes.

Ask for a focused critique to assess the brief and available evidence in the current chat.

## Use customer feedback

Use supplied board comments, approved support or sales feedback, session replays, and research observations. Record where each report came from. Keep identifying details out of task prompts.

Turn each obstacle into a task with an observable outcome. For example, if a customer found an extra fee late, ask for a total with that service included. Keep the expected amount and the proposed fix in the evaluator’s notes.

Vary the task, starting point, or constraint to test a different decision. Give each design the same task set. Label tasks without customer evidence as hypotheses.

## Browser walkthrough

Use `/mach review walkthrough` for the browser task on its own.

> /mach review walkthrough 01/1 and 02/1 on a phone. Find what it costs to cancel tomorrow's appointment. Stop before canceling.

- Mach defaults to **two neutral agents per task and design** when the host can provide independent agents and isolated browser sessions.
- Each visit starts at the same screen with matching sample data, viewport, permitted actions, and a stopping point.
- Visitors use what they can see on the page. They record what they expect before an action, what happened, and how they recovered.
- Use a persona only when a role changes what the visitor knows, what they can access, or what counts as success.

## Read the results

Findings name the round, state, screen size and evidence. The report explains which passes ran, where they disagreed and what remains unverified. A status change can show that someone checked off a fix. Confirming the fix itself takes evidence of the changed behavior or screen.

Give the most weight to what customers reported or did. Agent visits can uncover friction worth checking with people. Simulated preference votes carry no weight in the recommendation.
