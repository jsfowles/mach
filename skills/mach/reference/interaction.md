# Interaction

Start with the project's established control and the person's task. Preserve the meaning of the action when the input method or available space changes. Use [technical choices](technical.md) for standalone implementations.

## Choose the surface

| Need | Start with | Preserve |
| --- | --- | --- |
| Read a requirement or see the effect of an edit | Inline text or a live example | The input and decision together |
| Reveal occasional detail | Existing disclosure or native details | The current task, scroll position and a clear way to collapse |
| Explain an unfamiliar term | A short noninteractive hint | The same explanation on focus, with a touch alternative |
| Choose an option or use interactive help | A nonmodal menu or popover appropriate to the content | Reachable controls and a way back to the trigger |
| Concentrate on one blocking decision | The product's dialog or sheet | Clear choice, contained focus and a safe exit |
| Complete a long, multi-step edit | A full view when the current space is too constrained | Progress, draft and a route back |

Use a modal only when the underlying task needs to wait. Keep related changes inline when the surrounding context matters. If the person needs to interact with a preview, keep it reachable.

## Adaptive controls

- Let the available space, keyboard, pointer accuracy and task complexity determine presentation. A date picker might fit beside a desktop field but need a sheet on a phone. Preserve the selected date and range.
- Keep core actions visible or discoverable without hover. Keep hit areas stable during feedback. Pair pointer shortcuts with keyboard and touch paths. Preserve native text selection and scrolling.
- Use links for destinations and buttons for actions. Preserve modified clicks, Back and expected form submission. Give drag operations an equivalent non-drag action. Release outside, Escape, lost capture or interruption must clear transient state without committing a surprise change.
- For a live search, keep typing responsive. Preserve the query through no results or failure. Ignore stale results. Restore focus and position after opening and closing a result.

## Dismissal and return

Decide what closing means before choosing how to close. Follow the product's existing conventions. Apply the same protection to Escape, Back, an outside press, a swipe and the close button where each is supported.

| State | On dismissal | On return |
| --- | --- | --- |
| Optional tip | Hide it without changing the task | Respect dismissal for that hint. Suppress obsolete tips after success. |
| Optional coaching in progress | Exit the guidance | Resume the task with its previous work. Replay on request where supported. |
| Unchanged picker | Cancel the pending selection | Keep the last committed value and return focus. |
| Unfinished edit | Preserve the draft or use the existing discard decision when work would be lost | Restore the draft or show the last saved value after explicit discard. |
| Required step | Allow a safe exit when supported | Keep the prerequisite outstanding. Never treat leaving as completion. |
| Save in flight | Show what is pending. Closing the surface alone cannot cancel the save. | Show the known outcome or a way to recover without submitting twice. |

Track seen, dismissed, in progress and completed independently when they affect the next screen. Never infer completion from opening a view. Close only the topmost layer, then return focus to the opener or the next logical target. Keep session state isolated with [preview utilities](technical.md#shared-preview-utilities).

## Forms and permissions

- Match the real validation point. Explain requirements before entry. After failure, preserve valid values, link the error to the field and make the correction reachable. Handle temporary failures separately from invalid input.
- Cover relevant idle, hover, focus, pressed, selected, disabled, pending, success and error states. Explain why an important action is unavailable. Keep existing results during refresh when safe. Show measurable progress only when known.
- Guard against duplicate actions. Distinguish unsaved changes, stale data, a failed save and a successful commit. Recover conflicts without discarding a newer edit. Offer undo only if it works.
- Distinguish unavailable, view-only and editable access. A viewer may need to inspect a result and find the person who can approve it. Use actual roles, supported actions and access paths. A mock can illustrate the restriction. Real enforcement belongs to the application.

For keyboard behavior and announcements, use [accessibility](accessibility.md).
