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

The agent traces real screens back to their components, tokens, copy and interactions. It checks the rules against another screen or state and reports gaps. For example, a reservation button might use the existing seat toggle, preserve the preview disclaimer and restore the original label on undo.

## What gets saved

`brand use` saves one skill name in `.mach/brand`. `brand init` also creates `.agents/skills/studio-design/SKILL.md` from [the starter](../skills/mach/brand-template.md). The terminal command alone creates a starter. Ask your agent to finish it from project evidence before relying on it. Use [Listening Room](listening-room.md) as a complete example. The agent can do this from approved sources.

- Name the product and when to use the skill in the description.
- Point to the real sources of color, typography, components, art and copy. Keep paths relative to the project or skill. Describe fallbacks for missing assets.
- For animations, Mach uses your brand’s motion rules first. Include them inline or link a motion guide. If your brand has no motion guidance, Mach uses Impeccable / Animate when available. Without either guide, Mach uses its built-in motion checks.
- Put specialized rules such as pricing or motion in linked files. Say when each applies. Keep shared decisions short.
- Give the agent a concrete result to check. For example, “Keep the billing unit next to the price even on a 390px screen.”

For a shared project, distribute the selection with the project only if the name can be shared. Either include the brand skill in the project or have teammates install it separately. Keep private guides and licensed assets out of public repositories and board folders. Mach never fetches a missing brand.

## Selection order

1. The current request can name a skill, supply a path or skip branding for this task. A requested frame match takes precedence over defaults.
2. The project selection wins over automatic matching. Mach looks for the named folder in project skills first, then personal skills. It checks `.agents/skills`, `.claude/skills` and `.codex/skills`, respecting personal `CLAUDE_CONFIG_DIR` and `CODEX_HOME`. If neither has the skill, Mach checks enabled Claude Code and Codex marketplace plugins using the matching CLI. Other agents can read the skill by path.
3. If there is no selection, the agent can use a single clear match from the brief or project instructions. If none fits, Mach defaults to Impeccable when available to the agent, then to its built-in design guide. Both follow the project's components, docs and tokens. A missing selection target or conflicting copies need attention before work proceeds.

## Terminal equivalent

Run from the project folder. Set M to your installed board command. For the default Codex install use

```sh
M="$HOME/.agents/skills/mach/board/mock.mjs"
node "$M" brand                       # show the saved selection, if any
node "$M" brand init studio-design src/page.tsx src/tokens.css
node "$M" brand use studio-design     # or select an existing skill
node "$M" brand partner-design        # look up a skill without saving
```

Replace the example paths with files relative to your project root. Mach verifies the files and records their paths, without copying their contents. Omit the paths for a blank starter.

For Claude Code alone use `~/.claude/skills/mach/board/mock.mjs` or your configured skills directory. From a checkout you can use `node /path/to/mach/cli/mach.mjs brand`.

The nearest `.mach` directory or Git root sets the boundary. Outside Git use the same project root for setup and lookup. For a separate selection in a monorepo subproject, create its own `.mach` folder first. Removing just `.mach/brand` clears the selection.

To try the example, copy [listening-room.md](listening-room.md) to `.agents/skills/listening-room-design/SKILL.md` in a scratch project. From that project, ask Mach to select `listening-room-design`, open the demo and review the reservation flow. Keep the skill outside the served demo folder.
