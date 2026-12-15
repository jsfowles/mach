# Mach 1.0

Compare live HTML mockups side by side. Keep a version, leave a comment and ask for the next round. Phone, tablet and desktop share one local board.

## Install and try it

With Node.js 22 or newer and Git, run this from your project.

```sh
npx skills add jsfowles/mach
```

Choose your agent and installation scope when prompted. Start a new chat and ask

> Use Mach to open the example board.

Open the **Board** link. Click the first preview, then **Reserve a seat** and **Release seat**. Press Esc to leave the preview. Keep a round and add a comment. In a new agent chat, ask

> Use Mach to open the example board. Read my feedback and make the next round of the option I kept.

For your own project, try

> Use Mach to show two ways to simplify our signup page. Reuse our existing styles. Leave the app unchanged.

## Use your own brand

Already have a design skill? From your project, tell your agent

> Use Mach to select studio-design for this project.

Starting from your codebase?

> Use Mach to create a brand skill named studio-design from this project's existing components, tokens and approved copy. Select it here.

Mach saves the name in `.mach/brand`. A brand skill is an ordinary folder with a `SKILL.md` file. Keep it in your project or install it separately. No brand is required. See the [brand guide](docs/brands.md) and [complete example](docs/listening-room.md).

## One skill, several workflows

Ask in plain language, use `$mach` in Codex or `/mach` in Claude Code. These are chat requests. Mach reads the relevant guide for the job.

| Ask Mach to… | What you get |
| --- | --- |
| **Explore** two signup layouts | Live options with stable IDs |
| **Animate** the illustration | Replayable motion and a reduced-motion check |
| **Iterate** on 02 using my comments | Another round beside the original |
| **Compare** the last two rounds | A board link and the tradeoffs |
| **Review** the kept round | Findings by option and size |
| **Status** or open the board | Existing links, feedback or recorded usage |
| **Share** the board | Explanation of who can see it before any external sharing |
| **Brand** setup | A reusable project selection or starter skill |

Open **Run details** in the top bar for measured time, skills, agents, tools and issues. Expand **Details** for rounds, checks and recorded usage. Each batch counts once.

## Other install options

To install for both Codex and Claude Code and start the demo in one step, run

```sh
git clone https://github.com/jsfowles/mach.git && cd mach && node install.mjs --demo
```


- **Local installer** — `node install.mjs` adds Mach for Codex and Claude Code. Add `--codex` or `--claude` to pick one. It copies the skill to `~/.agents/skills/mach` and/or `~/.claude/skills/mach`, respecting `CLAUDE_CONFIG_DIR`. It adds a `mock` shortcut only where that name is free. If you already use Mock, ask for **Mach** to use the new workflows.
- **Skills CLI** — run `npx skills add jsfowles/mach --skill mach -g -a codex claude-code` to install only Mach. This installs globally for both apps.
- **Another agent** — give it [SKILL.md](skills/mach/SKILL.md) or copy the whole `skills/mach` directory. It needs local files and Node. No additional design skills, API keys or browser downloads are required by Mach.
- **Try without installing** — run `node cli/mach.mjs demo`. Use `node cli/mach.mjs help` for board commands or `node cli/mach.mjs doctor` for setup. The installer prints these paths for installed copies too.

Playwright with Chromium enables automatic screenshots. Otherwise inspect live frames in a browser. Ask the agent which checks it could verify. Impeccable and other installed skills can supplement your project rules.

## Files and updates

Project boards live in `.mocks/`. The local index and writable demo live under `~/.mocks`. Set `MOCK_HOME` for a separate index and demo. Rerunning the demo keeps feedback. Only serve trusted HTML and assets. Keep secrets out of boards.

For linked installs, update the source checkout. For copied installs, move the old `mach` folder outside the skills directory before reinstalling. The local installer refuses to replace a different copy. Start a fresh chat after changes. To uninstall, remove the installed Mach skill and only shortcuts you created with it. Your board files stay in place.

A running hub can still be on the previous version. Check `doctor` and `list` first. The `stop` command pauses **all** boards on that hub. Once everyone is done, stop it and use `serve <board-folder>` or `demo` to reopen. See the [board reference](skills/mach/reference/BOARD.md) for recovery.

Links stay local by default. [External sharing](skills/mach/reference/share.md) through ngrok exposes all current and future boards on the hub and allows comments and Keep. Use a separate hub for a subset.

## Repository

[The skill](skills/mach/) contains its own guides, board runtime and demo. [The shortcut](skills/mock/SKILL.md) delegates to it. The installer and CLI share the same files. Run `npm test` for installer, brand and board checks. Browser coverage depends on the engines available locally.
