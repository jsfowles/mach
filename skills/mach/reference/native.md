# Native apps

Use this guide for app screens and device-specific constraints. Mach HTML demonstrates layout and intent. Label native behavior as simulated. Start from the app's current components and navigation, even when a web mock would be simpler to build differently.

## Adapt the task

Keep the destination, selection and draft stable when width, height, keyboard or window posture changes. Decide whether a second pane helps the task. Keep content clear of system bars, safe areas and hinges. Preserve a route back from the detail view when panes collapse.

| Decision | iOS | Android |
| --- | --- | --- |
| Navigation | Reuse tabs for existing destinations, the navigation stack for hierarchy and sheets for subtasks. Preserve edge Back. | Follow the app's destinations, Back behavior and window-specific navigation. Protect content from system bars and the keyboard. |
| Touch | Aim for at least 44 × 44 pt and separate adjacent actions. | Aim for at least 48 × 48 dp with distinct hit areas. |
| Type | Use app text roles and allow for Dynamic Type, including larger accessibility sizes. | Use scalable sp roles. Allow controls to grow with font settings and translation. |
| Color and controls | Use semantic colors, approved symbols, existing materials and supported contrast settings. | Use the current scheme and components. Use dynamic color only where supported or requested. Reserve floating actions for an existing primary task. |
| Feedback | Preserve familiar transitions and unsaved work on sheet dismissal. | Keep important recovery actions available after transient feedback disappears. |

Across platforms, preserve accessible names, reading order, reduced-motion feedback, theme support and alternatives to gestures. Use representative lists. Reserve threading or list optimizations for a measured issue in the real application.

## Evidence

Report the relevant phone, tablet, split-screen, orientation and foldable constraints. Separate HTML observations, simulator or emulator results and physical device checks. Leave VoiceOver, TalkBack, platform text scaling, system gestures and device attachment to explicitly requested verification. Name the affected task, evidence and next step for each gap.
