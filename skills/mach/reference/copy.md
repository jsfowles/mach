# Interface copy

Use the project's vocabulary, voice and verified facts. Start with the question a reader needs answered. Remove a sentence if the next action stays equally clear without it.

## Make the choice predictable

- Use a heading to identify the task or object. Give similar items distinguishable names. Keep the decision and the detail that changes it together.
- Name the action and its object. A button that copies a message can say “Copy request”. Use “Send request” only if it sends. State who is affected before a consequential action.
- Keep everyday actions visible. Move rare detail behind existing disclosure. Preserve prices, units, eligibility, renewal terms and consequential defaults even when simplifying.
- Keep labels visible after typing. Give examples as hints. Put format requirements by the input. Use the visible label in the accessible name and give icon controls a concrete action name.

## Write for the actual state

| Situation | Example | Check |
| --- | --- | --- |
| A save is pending | “Saving changes…” | Avoid premature success and made-up percentages. |
| A saved change takes effect later | “New hours apply to bookings from Monday.” | Verify the date and what happens to existing bookings. |
| A request failed and the draft is intact | “We couldn’t send the request. Your draft is here. Try again.” | Verify the draft and retry behavior. |
| An image is missing from a review | “Only the original image is available. Ask for the updated image before approving.” | A note describing a fix cannot establish the visual result. |

Use these examples only when true. Distinguish expired sign-in, denied access, missing records and temporary outages. State what remains safe and the next supported action. Use [empty states](ux-reasoning.md#empty-states) when there is no content.

## Language and data

Write whole translatable messages. Use the project's plural, casing, calendar and search rules. Use project formatters or Intl with an explicit locale, time zone and currency where relevant. Keep identifiers intact. Preserve names, spelling, diacritics and joiners. Do not assume one spelling normalization suits all searches.

Try a longer translation, an unusually long name and a value that gains a digit. Keep important words visible at larger text sizes. Follow [layout](layout.md) for direction and overflow.
