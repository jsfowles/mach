---
title: Design guides
description: See which rules Mach brings to a design and which decisions come from your project.
order: 6
---

## Follow the person's task

Start with the situation, the goal, and the first useful result. For someone arriving at an event page, that might be finding the time and whether seats are available.

Ask what they see first, what they expect to happen, where they might hesitate, and how they recover. Check what proves success. Use the answers to change the design.

For onboarding, guide people to the first result in the real product. Add a tour or checklist when it solves a specific problem. For an empty state, check why it is empty. A new account, a filtered list, and a failed load each need a different next step.

## Design in context

Start from the closest existing page or screen. Preserve its navigation, spacing, surrounding content, and relevant states. Reuse the project's components, tokens, copy, and assets.

If the boundary changes what the options would show, Mach asks one specific question with a recommendation.

> Should I replace just the hero or include the pricing table below it? I’d keep the table so we can judge the hero on its own.

## Use your brand

Mach starts with the project and the matching brand guide. Use `/mach brand` to choose a guide or ask Mach to create one from existing source. A project without a brand guide can use Mach on its own.

> Use Mach to create a design skill from our components, styles, copy, and motion. Show me which files shaped it.

See [Use your brand](https://github.com/jsfowles/mach/blob/main/docs/brands.md) for project and organization settings.

## Read the bundled references

Mach loads the guides relevant to the request. These are the same files shipped with the skill.

- [UX reasoning](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/ux-reasoning.md) covers first use, contextual help, empty states, and what changes before and after an action.
- [Design foundations](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/DESIGN.md) covers visual hierarchy, layout, type, color, and creative directions.
- [Interaction](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/interaction.md) and [motion](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/motion.md) cover controls, dismissal, return, and reduced motion.
- [Technical guidance](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/technical.md) and [native design](https://github.com/jsfowles/mach/blob/main/skills/mach/reference/native.md) cover implementation and platform choices.
