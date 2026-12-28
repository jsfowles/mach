# Evidence for Mach walkthroughs

Use [neutral walkthroughs](../skills/mach/reference/walkthrough.md) to find steps worth testing with people. Ask AI to turn real feedback into tasks and trace each finding to its source. Give simulated preference votes no weight when choosing a design.

## Proposed workflow for Mach

1. **Find a real decision.** Start with a [round comment](../skills/mach/reference/BOARD.md) or an approved, de-identified support question. Keep its source and date. Label a task without that evidence as a hypothesis. [GOV.UK’s discovery guidance](https://www.gov.uk/service-manual/user-research/start-by-learning-user-needs) lists support records, analytics and prior studies as starting points.
2. **Write a neutral task.** Describe the goal in the buyer’s words. Keep feature names, expected amounts and the preferred path in the evaluator’s notes when they would give away the answer. [GOV.UK’s examples](https://userresearch.blog.gov.uk/2019/08/05/advice-for-better-moderated-usability-testing/) illustrate the effect of task cues.
3. **Try the task on each round.** Run two fresh agents per design with the same starting data and viewport. Vary the goal next. Check the answer, the final screen and any recovery separately. Label missing mock functionality. A repeated action alone cannot establish frustration. [Fullstory documents this limitation](https://help.fullstory.com/hc/en-us/articles/360020624154-Rage-Clicks-Error-Clicks-Dead-Clicks-and-Thrashed-Cursor-Frustration-Signals).
4. **Ask people to do the same task.** Give each participant one design first. Hold back agent findings. Record the answer and what the participant did before asking a follow-up. Save their words separately from the team’s interpretation, as in [GOV.UK’s analysis method](https://www.gov.uk/service-manual/user-research/analyse-a-research-session).
5. **Compare issues by step.** Group duplicate reports and link each to a screen or an approved excerpt. Show what both groups encountered, what only people encountered, and what only agents encountered. Keep conflicting observations. Use the [existing review](../skills/mach/reference/review.md) to recommend the smallest change and repeat the task.

## A pilot with a pricing calculator

**Task for both groups**

> You have one location and eight staff profiles. You want calls and texts answered around the clock. Show your partner what to budget each month.

**For the evaluator**

Record the first amount the participant quotes, what they think it covers and the final amount on the screen. If two prices appear, check whether the participant combines them independently. Avoid mentioning the surcharge during the task.

After the participant finishes, ask “What on this page led you to that amount?” If the participant names a separate charge, a useful follow-up is “Where did you expect to see it?” Keep the initial answer even if the person revises it.

| Evidence | What Mach can report |
|---|---|
| Agent calculated a combined price and the receipt showed only the base quote | The combined quote was unavailable in that visit. Link the final screen. |
| A participant quotes only the smaller amount | Record the amount and their explanation. Check whether the omitted service was intentional. |
| A session replay shows repeated taps | Name the control and the outcome. Leave the reason open until the person explains it. |

Have a reviewer mark problems in the human sessions before reading the agent report. Match findings by goal, step and consequence.

- Count distinct problems people encountered that the agents missed.
- Track which agent findings a reviewer could reproduce and which people also encountered. Leave unmatched findings open.
- With the same number of visits, compare the new problems revealed by changing the task with those revealed by changing the persona.

Start locally with approved inputs. Strip identifying details and keep participant material out of exported boards. The [sharing guide](../skills/mach/reference/share.md) describes what each sharing method exposes.

## AI can ask and organize questions

In a [60-person study of follow-up questions](https://doi.org/10.1080/10447318.2024.2427978), GPT-4 prompts added detail to issues participants had raised but identified fewer new issues. Start with a fixed, open question. Allow one optional follow-up grounded in the participant’s own answer. [Maze](https://help.maze.co/articles/3794875595-collect-in-depth-answers-with-open-questions-and-ai-follow-ups) offers a related pattern with skippable questions.

A [randomized trial with 60 participants](https://doi.org/10.1145/3772318.3791653) compared AI and human moderators on a note-taking app. The study detected no significant difference in task performance or verbalization. Participants rated the AI moderator lower on social measures. This leaves open how people would discuss pricing or trust.

In a [study with 24 UX evaluators](https://arxiv.org/abs/2112.12387), explanations helped researchers review usability videos. The authors simulated the assistant. For Mach, pair each proposed finding with the observed action, result and an evidence link so a reviewer can check it.

## Where agents and people differed

**First clicks.** [Kuric and colleagues’ preprint](https://arxiv.org/html/2605.18302v1) compared GPT-4.1 with 3,431 people across 45 tasks in 12 studies. The model saw images and a list of possible targets. It matched the most popular target on 71% of tasks. The distribution of clicks differed significantly on 53%. Detailed audience profiles gave no significant advantage over generic ones.

**Paths.** In [a preprint on Amazon Rufus](https://arxiv.org/html/2509.21501v1), 40 people finished the shopping study. Agents using simplified HTML averaged a similar number of chat turns. They opened more recommendations per session, 1.9 compared with 1.2 for people. The authors used one model and one shopping assistant.

**Feedback.** [Walmart’s CHI workshop paper](https://ceur-ws.org/Vol-4249/paper2.pdf#page=3) compared 16 AI personas with feedback from 150 people about one shopping feature. Both groups confused Quick Add with search. The simulations sometimes assumed people understood automation and missed pauses and rereading. The study had no neutral prompt comparison.

## When profiles helped

**Next actions.** In [OPeRA, a peer-reviewed ACL 2026 paper](https://aclanthology.org/2026.acl-long.2033.pdf#page=7), four models predicted shoppers’ next actions from 90 recorded sessions involving 15 people. Adding shopper profiles helped all four classify the kind of click, such as opening reviews. [None improved at predicting the exact next action.](https://aclanthology.org/2026.acl-long.2033.pdf#page=8)

**A/B tests.** [SimGym](https://arxiv.org/html/2605.19219v1), a study of 50 shops, ran 600 browser agents per shop in each of two trials. Given shopping intent alone, agents predicted the direction of change in add-to-cart rates 44% of the time. Adding profiles built from each shop’s past traffic raised agreement to 77%. The authors measured one shopper segment across stores. That result tells us little about an individual’s route through a mock.

For a role comparison, change something the visitor can use. Give a reviewer the approved reference, or start from a view-only screen. Keep a neutral run for comparison. Two visits are Mach’s working default. The studies above establish no minimum visit count for Mach.
