# Motion

Use the project's timing and established transitions first. Use [Animate](animate.md) to compare variants or expose tuning on the board. For each moving element identify its trigger, what it communicates and the resting state.

## Feedback

- Open on the task. Give a frequent input a short, direct response. Allow more travel only when it clarifies a larger change of place or hierarchy. Keep active controls responsive throughout.
- Preserve the identity of an item as it moves. Keep the hit area stable and animate an inner layer. Give equivalent feedback on keyboard and touch. Use a common progress value for events that must land together.
- Prefer one useful effect. Keep delays bounded. Use the project's easing or a quick ease-out for an arrival. Let a dismissed item leave quickly. Support reversal from the current position when an action is interrupted.
- For fun, choose a detail that fits the moment, such as a small illustration on a first success. Let people continue immediately and skip repeats. Use sound or haptics only when requested, supported and initiated appropriately.

## Pick the mechanism

| Situation | Fit |
| --- | --- |
| A reversible control or appearance change | Start with a CSS transition. Prefer transform or opacity when they describe the change. |
| A sequence needs replay, seeking or interruption | Use the existing timeline or Web Animations API. Reuse the current progress on reversal. |
| A change of view needs continuity | Preserve the shared object and enhance the normal transition only when supported. |
| An object needs physical feedback | Reuse a project spring where it serves the interaction. Keep the resting state stable. |
| Scroll position itself explains progress | Keep normal scrolling and content available without the effect. Avoid taking over scrolling. |

## Interruption and reduced motion

Consider a repeat click halfway through, a view change during playback and the reduced-motion setting. Cancel stale callbacks. End in the state matching the latest input. Board replay must reset timing without duplicating listeners or actions.

For reduced motion, remove large travel, zoom, parallax and decorative loops. Use an immediate state change or brief stationary cue. Keep position, progress and result clear. Pause hidden work. Provide a pause for unprompted motion lasting over five seconds. Keep the full task available if an animation fails.

In a requested check, compare trigger, interruption and final state. Separate what the source describes from what playback showed. Use [performance](performance.md) if a transition stalls.
