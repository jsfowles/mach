# Accessibility

Apply these constraints while designing. For a requested check, identify the exact round, state, input and evidence. A source check cannot establish what a screen reader announces.

## Follow the task

- Use semantic regions, headings, lists, tables, forms, links and buttons. Keep reading and focus order meaningful after reflow. Prefer native semantics. Add ARIA to convey a specific missing name, relationship or state.
- Match accessible names to visible labels. Name icon buttons by action. Describe informative images by purpose, leave decorative images silent and make meaningful chart data available in text.
- Reach and operate every action by keyboard. Keep focus visible and clear of fixed elements. Avoid positive tab order. Offer a keyboard and single-pointer alternative to dragging. Keep cancellation and recovery available.
- Use Mach’s 24 × 24 CSS pixel minimum for web targets and aim for 44 × 44 on touch. Keep adjacent actions distinct. Use [platform targets](native.md) for native designs.
- Check [contrast and state cues](color.md#make-the-meaning-survive). Preserve text scaling, focus, reflow and the main action at 200% zoom. Check a narrow view with long labels and the relevant language direction.

## Changes of state

For a modal, name it, move focus to a useful starting point, keep the background inert and restore focus on close. In a nonmodal surface, preserve access to the page. Use [dismissal rules](interaction.md#dismissal-and-return) for unfinished edits.

Keep requirements visible and associate field errors with the relevant control. Make a failed submission easy to locate and correct. Announce important asynchronous changes without repeatedly interrupting typing. Avoid moving focus for routine success. After removing the focused item, move to a logical neighbor.

Keep outcomes clear with motion reduced. Avoid relying on a fleeting toast, animation, color or audio alone. Preserve a way to pause long automatic activity.

## Evidence

In a requested audit, prioritize blockers in the primary path, then secondary barriers. Use the project's existing checks where authorized. State separately what source, keyboard, touch and assistive technology checks established. Report untested devices and interactions without claiming conformance.
