# UX reasoning

Use the brief, project and prior feedback to describe the task in one sentence from the person's point of view. Include their situation, goal and reason.

> I finish work at 6:30 on Saturday and need to know when the music starts so I can decide whether to reserve a seat.

Walk through the task from their starting point. Use the questions that could change a design decision.

- **Arrival.** Where did they come from? What do they already know? What needs to be clear at a glance?
- **Next action.** What will they look for first? Can they tell what to do and predict the result?
- **Hesitation.** What might they misunderstand or worry about? Put the answer beside the decision. Show the consequence when words alone leave it unclear.
- **Effort.** How soon can they reach a useful result? Remove repeated work and unnecessary choices. Preserve safeguards and shortcuts for returning users.
- **Recovery.** If they make a mistake or get stuck, can they continue without losing their work?
- **Completion.** What visibly changed? Can they tell what succeeded, what remains and whether they can stop?

## Use the answers

- **Explore.** When the approach is open, give each option a different reason it might help. A schedule first helps someone check timing. A description first helps someone decide if they'd enjoy the event.
- **Iterate.** Revisit only the affected steps. Preserve settled decisions. For a visual tweak, check that the same action stays easy to find.
- **Review.** Point to the moment someone might hesitate, explain why and recommend the smallest useful change. Distinguish predicted confusion from observed behavior.

Use these questions to guide the design. Share the decision they changed and the trade-off. Only a requested [browser walkthrough](walkthrough.md) can supply new observations of an agent using it.

## Design in context

For an existing page or screen, identify what the option replaces and what stays before starting the board. Use the current route, brief and prior decisions. If two plausible boundaries would change the result, ask one specific question and wait. “Should I replace just the hero or include the pricing table below it? I’d keep the table so we can judge the hero on its own.” Skip the question when the scope is clear.

Keep the current navigation, header, sidebar, footer, page spacing and adjacent content across options. Change only the agreed area. Show a component in isolation only when requested.

Prefer rendering each option in the actual page or app. For standalone HTML, share the surrounding markup, styles and assets from the current implementation across options. Flag any stand-in. Before adding a preview, check the boundaries at each requested size. Keep sticky controls clear of navigation and show each neighboring section exactly once.

## First useful result

Finish the sentence “They can stop once they can ___.” Use a result they can observe. For an invited teammate, that might be finding the assigned review. Creating an account alone does not get them there.

Recover the audience, entry point, prerequisites and desired result from the request, project and prior decisions. If the result is still ambiguous and would change the work, ask one specific question with a recommendation and wait. For example, “Should the owner finish with a service ready to book or a confirmed first appointment? I’d start with a bookable service because the owner can finish without a client.”

For a planning request, stop at the brief. For authorized design work, proceed once the choice is clear. Keep durable product documentation and shared settings unchanged unless requested.

## Onboarding

- Start at the actual entry point. Preserve invitation context, existing sign-in options, known details and progress. Show what this space is for and the next useful action. Collect only required inputs or answers that change the next step.
- Try doing the real task in place. Separate optional education from prerequisites. Give a useful default only when supported and reveal important consequences before commitment.
- Use a welcome screen, checklist, progress indicator or guided tour only if it solves a specific orientation problem. Let people interact with real controls, skip optional guidance and continue. Preserve drafts on exit. Support replay where it exists.
- Practice with clearly marked samples. Demonstrate the result without creating records or notifying anyone. Make the example safe to repeat.
- End where the result is useful. A new appointment might appear on the calendar with its time and client. Celebration, a separate completion screen and a suggested next task are optional. Avoid repeating introductory steps on return.

## Contextual help

Name the question blocking the decision. Fix unclear labels or missing information first. Add help only if it answers something the person still needs to know.

| Need | Treatment | Example for a cancellation policy |
| --- | --- | --- |
| Understand the consequence before saving | Keep the consequence visible beside the setting | “Clients who cancel within 24 hours pay 50% of the service price.” |
| Check the effect of a choice | Let the person inspect a real example or supported preview | “Preview what clients see when booking.” Show the selected rule and the fee for the sample appointment. |
| Investigate exceptions later | Link to an existing, specific reference | “How cancellation fees apply to packages” |
| Already clear | Omit extra guidance | A plainly labeled input with its unit and an unambiguous result needs no tooltip. |

Use product facts in place of example values. Keep required instructions visible. Never invent a help center, tutorial, shortcut or preview. For optional hints and interactive help use [interaction](interaction.md#choose-the-surface).

## Empty states

Determine the cause before writing the screen. Different causes can leave the same blank area.

| Cause | Show | Next useful step |
| --- | --- | --- |
| First use | What will appear and why it matters | Create or import if permitted. Offer a template only if available. |
| Cleared by the person | A quiet acknowledgment | Restore if possible, or add another item. |
| No search matches | The query and scope | Edit or clear the query. |
| Filters hide existing items | Active constraints | Relax the relevant filter without losing the search. |
| Missing prerequisite | What must happen first | Take the person to that step and preserve the return path. |
| Restricted access | What they may see and who can act | Offer an existing access path or explain whom to contact. |
| Load failed | What failed and what remains available | Keep prior results when safe and offer a supported retry. |

Show loading separately. Never show “Create your first…” while the result is unknown. Illustration and help are optional. Match the action to the person's access.

## Before and after

For each consequential step, trace what is visible **before**, what the person expects, what changes **during** the action and what proves success **after**. Include the likeliest failure and return path. Carry selection, position and unfinished work through transitions where useful.

For a handoff, copying a request proves only that it was copied. Until someone confirms delivery, keep the handoff pending. After confirmation, identify who acts next and keep the route back to the queue available. A clearer label cannot repair a missing transition.

Use [dismissal and return](interaction.md#dismissal-and-return) for interruptions. Demonstrate relevant states in the same interaction. Create separate board options only for actual alternatives. Distinguish observed completion, comprehension, time and abandonment. Leave unmeasured claims open and send no analytics from previews.
