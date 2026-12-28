# Performance

For a mock, make the important content available early and model a believable slow path. Reserve profiling and production changes for a request that includes them.

## During design

- Render the first useful view with the assets it needs. Size approved responsive images for their display, reserve dimensions for media and embeds, and defer offscreen images. Keep the main image discoverable early. Reuse available font weights with compatible fallbacks.
- Keep prior results visible during refresh when safe. Convey what is pending. Use a placeholder when the shape is known and the wait warrants it. Show a useful retry on failure. Connection hints alone cannot establish whether a request will work.
- Keep typing and selection responsive. Cancel obsolete searches, batch layout reads and writes and schedule visual updates by frame. Avoid allocating persistent layers for every item. Pause hidden effects without hiding essential content, search targets or focus.
- Use realistic list sizes. If the product already windows large collections, preserve selection, scrolling, reading order and focus. Avoid complexity for a short list.

## When asked to measure

Reproduce the slow action with the same route, input, records, device, viewport and cache conditions. Identify the metric, measurement source and baseline. Use the project's profiler and budget. For web work without a budget, the following are reference points for measured results.

| Symptom | Reference | Inspect first |
| --- | --- | --- |
| Main content appears late | LCP 2.5 s | Actual largest element, request chain, font or image discovery |
| Input responds late | INP 200 ms | Work blocking the input, repeated rendering and layout before the next paint |
| Content shifts | CLS 0.1 | Late assets, dynamic inserts and reserved space |

Separate a local trace from field data. A short simulated run cannot establish production metrics. Compare the same trigger after a change and state what remains unmeasured.

Inspect actual bundles and request order before proposing splitting, inlining, preloading, caching or containment. Keep independently cacheable assets when useful. Profile repeated renders and drawing before adding framework optimizations or background work. Leave shared API, compression, protocol and delivery changes to the owning project. Use existing telemetry only when authorized.
