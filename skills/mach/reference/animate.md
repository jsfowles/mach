# Animate

Use [explore](explore.md) for new options. For an existing option use [iterate](iterate.md) once. Keep the original ID, approved copy, facts, art and resting layout. Choose the motion guide once using [Mach’s brand selection](../SKILL.md#before-creating-revising-or-reviewing). Apply the checks below whichever guide you use.

## Motion checks

Use the requested trigger and ending in every option. When one event sets another’s timing, drive both from the same progress. If text should finish as a dot arrives, check the final text state at the dot’s arrival. Keep content fixed and vary the motion itself.

Make motion replayable. Cancel or reset interrupted timelines. Preserve a meaningful static state and functional feedback under reduced motion. Do not present a static image as interactive.

## Let the reviewer tune it

“Too slow” or “too shaky” costs a round for each guess. Give every motion round sliders, so the reviewer sets the feel and saves it. Put each value they may change on `:root` as a custom property, use it everywhere that value appears, and list it in the page:

```html
<style>:root { --speed: 320ms; --distance: 240px; --stop: linear; }</style>
<script type="application/json" data-tune>
[
  { "name": "--speed", "label": "Speed", "from": 2000, "to": 150, "step": 10, "unit": "ms", "ends": ["Slower", "Faster"] },
  { "name": "--distance", "label": "Distance", "from": 0, "to": 480, "step": 10, "unit": "px", "ends": ["Shorter", "Longer"] },
  { "name": "--stop", "label": "Stop", "choices": { "Hard": "linear", "Soft": "cubic-bezier(0.16, 1, 0.3, 1)" } }
]
</script>
```

- The round then has a **Tune** button. `add` and `round` print which sliders it shows, or what is wrong with the list.
- List three to five values that change the feel. Use plain labels and ends. `from` is the left end and may be the larger number. Units are `ms`, `s`, `px`, `em`, `rem`, `%`, `deg`, `vw`, `vh` or none. A page takes up to eight values, with 2 to 4 choices in a list.
- Read a value in a script with `getComputedStyle(document.documentElement)` each time the motion starts, never once at load.
- CSS animations replay by themselves. For motion a script runs, start it over on the board's signal: `addEventListener('mach:replay', (e) => { e.preventDefault(); play(); })`.
- **Save** makes a new round from a copy of the page, with the chosen values in a `<style data-tuned>` at the end of the head. Its note starts with “Tuned on the board”. Those values are the reviewer's decision, so keep them in later rounds and in the build.
