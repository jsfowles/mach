# Bring your brand to Mach

Use a standard design skill with any name, such as `studio-design`. It can live in a separate private repo. It needs no Mach-specific code. Pick a trusted skill that describes the right product.

## Give the agent one instruction

| You want | Say this in the project |
| --- | --- |
| Use an installed skill going forward | Use Mach to select studio-design for this project. |
| Start from the existing site | Use Mach to create studio-design from our components and tokens. Select it here. |
| Try a different brand once | Use Mach with partner-design for this mock only. |
| Use the supplied design alone | Skip brand skills for this request. Match the supplied frame. |
| Check the selection | Which brand skill has Mach selected for this project? Show its path. |
| Clear it | Remove this project's Mach brand selection. Keep the design skill. |

## Learn from a project

Ask your agent in the project folder.

> Use Mach to create a design skill from our marketing pages. Show me the decisions and the files behind them.

The agent traces real screens back to their components, tokens, copy and interactions. It checks the rules against another screen or state and reports gaps.

## What gets saved

Selecting a skill saves its name in `.mach/brand`. Creating one also writes `.agents/skills/studio-design/SKILL.md` from [the starter](../skills/mach/brand-template.md). Mach records the paths of the files you point it at, without copying their contents. Removing `.mach/brand` clears the selection and keeps the skill.

A starter alone is incomplete. Ask your agent to finish it from project evidence before relying on it. [Listening Room](listening-room.md) is a complete example.

A good brand skill does four things.

- It names the product and when to use the skill.
- It points to the real sources of color, typography, components, art and copy, with paths relative to the project or skill.
- It keeps specialized rules such as pricing or motion in linked files and says when each applies.
- It gives the agent a concrete result to check. For example, “Keep the billing unit next to the price even on a 390px screen.”

For animations, Mach uses the project’s timing and interaction rules and fills gaps with its [motion guide](../skills/mach/reference/motion.md).

Share the selection with a project only if the name can be shared. Either include the brand skill in the project or have teammates install it separately. Keep private guides and licensed assets out of public repositories and board folders. Mach never fetches a missing brand.

## Which skill wins

1. What you ask for in the request: a named skill, a path, or no brand at all.
2. The project’s selection.
3. A single clear match for the project.

Mach applies [UX reasoning](../skills/mach/reference/ux-reasoning.md) under every brand. Its [built-in guides](../skills/mach/reference/DESIGN.md) cover open decisions. No other design skill is required.

Lookup paths, monorepo setup and the terminal commands are in the [agent guide](../skills/mach/reference/brands.md).
