# Technical choices for previews

Start at the nearest project example. Name the component or helper and the specific behavior it lacks before adding anything. Reuse existing tokens by meaning. Use the project's stack for a requested build and small live HTML, CSS and JavaScript for standalone rounds.

## Keep the preview isolated

Use the existing board, live reload and per-round source paths. Scope styles to the option. Share only fixed content, controls and genuinely identical behavior. Keep composition, motion experiments and mutable state independent. Never edit a shared file in a way that changes a saved round. Version the changed part with the revision.

Use labeled sample data. Simulate sign-in, permission checks, validation, pending work, success, failure and recovery only where relevant. Avoid real API writes, messages, analytics, service workers, app injection, policy changes and automatic installs. Record the proposed behavior separately from anything the build would need to enforce.

## Controls

| Job | First choice | Check |
| --- | --- | --- |
| Simple disclosure | Existing control or HTML details and summary | Operates by keyboard and preserves context |
| Optional hint | Project hint, with required information inline | Focus and touch access without trapping the reader |
| Interactive help or light overlay | Project popover or supported native popover with a trigger | Reachable controls, placement near edges, focus return and safe dismissal |
| Blocking task | Existing dialog or sheet, or a named native dialog opened with showModal() | Initial focus, inert background, Escape, draft protection and return target |
| Guided practice | Real controls with local examples and optional inline steps | Exit guidance without losing progress or completing a required step |

Keep a working inline path when an enhancement is unavailable. Where a menu needs arrow navigation, reuse the project's keyboard pattern. A popover alone supplies no menu behavior. Reuse the project portal for clipping issues when available. Check the actual supported browser range before relying on a new API.

## Shared preview utilities

Use existing helpers before copying a recipe. Keep a one-off local. When several options need the same helper, place the common part in a board-local module and create a fresh instance per demo. Copy only what the interaction needs. Leave earlier versions in place.

**Progress and dismissal.** Keep state in memory by default. Use independent facts so closing guidance never marks the task complete.

```js
const createProgress = () => {
  const facts = new Set()
  return {
    mark: fact => facts.add(fact),
    has: fact => facts.has(fact),
    showHint: () => !facts.has('dismissed') && !facts.has('completed'),
    reset: () => facts.clear()
  }
}
```

Create one instance per task and round. Mark seen when shown, dismissed when explicitly closed and completed only when the result is visible. Keep the draft separately. To demonstrate a return after refresh, use the existing session helper or tab-scoped sessionStorage only for sample state. Key by board, option, revision and task. Fall back to memory if unavailable. Remove only that demo's key on reset.

**Interrupted work.** Give each rendered surface its own lifetime. Tie temporary listeners to it. Use the same cleanup on close, reset, replay and replacement.

```js
const watchPreview = (target, handler) => {
  const controller = new AbortController()
  target.addEventListener('input', handler, { signal: controller.signal })
  return () => controller.abort()
}
```

Cancel timers and animation frames separately. Ignore obsolete responses after a newer search or a change of view. For overlays, reuse the same [dismissal decision](interaction.md#dismissal-and-return) across all exits. Use the board's [Tune and replay](animate.md#let-the-reviewer-tune-it) for motion options.

## Ambitious ideas

Build a readable static state first. State the user benefit, simpler fallback, device risk and implementation cost. Prototype only the requested effect.

- Start with CSS for presentation, SVG for scalable shapes and canvas for pixels. Reach for a graphics renderer only for an actual scene. Preserve meaningful live text and accessible values. Keep sensors and audio off by default.
- For data, use the project's chart approach and representative density. Animate only when people can follow the same items. Keep labels and offer immediate updates with reduced motion.
- Use feature detection around optional effects. Register typed properties only if interpolation needs them. Prefer reversible motion. Pause work when hidden.
- Keep a representative list before introducing windowing. Use [performance evidence](performance.md) before proposing workers, offscreen drawing, extra dependencies or compiled modules. Reserve production changes for the build.

## Handoff

Distinguish what the mock demonstrates from real data, durable storage, authentication, conflict resolution, analytics and server enforcement. Name the owning project pattern and unresolved decisions. Only an explicit [build](iterate.md#build) carries approved behavior into application code.
