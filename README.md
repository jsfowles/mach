<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/mach-dark.svg">
    <img src="skills/mach/board/mach.svg" width="220" alt="Mach">
  </picture>
</p>

<p align="center">
  <strong>Explore UI ideas at Mach speed.</strong><br>
  Compare live mockups side by side. Keep the ones you like.
</p>

<p align="center">
  <a href="https://mach.jsfowles.com">mach.jsfowles.com</a> &nbsp;·&nbsp;
  <a href="#install-mach">Install</a> &nbsp;·&nbsp;
  <a href="docs/brands.md">Use your brand</a> &nbsp;·&nbsp;
  <a href="skills/mach/reference/share.md">Share a board</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/listening-room-comment.png">
  <img src="docs/listening-room-board.png" width="100%" alt="Mach board showing the Listening Room event page on phone, tablet and desktop">
</picture>

## Install Mach

Run this in your project with Node.js 22+ and Git. Choose your agent when prompted.

```sh
npx skills add jsfowles/mach --skill mach
```

Start a new chat and try this prompt.

> Use Mach to start the example board and send me the link.

Each project keeps its boards in its own `.mocks` folder, and a board's menu shows only that project. Git worktrees share the same boards.

Open the **Board** link in your browser. Click a preview to try it, then press <kbd>Esc</kbd> to return. Choose **Keep** on your favorite and **Comment** to request a change.

On your first project, pick desktop, mobile or both. Mach remembers. **Keep** brings up the other size for that design. Ask for tablet whenever you need it.

<details>
<summary><strong>Prompts to try next</strong></summary>

**Revise the demo**

> Go with 02 and make the headline shorter. Keep the photo.

Small edits stay in one spot. Open **+N earlier** to see past versions.

**Explore your own project**

> Use Mach to show two ways to simplify our signup page. Reuse our styles and leave the app unchanged.

**Compare motion**

> Use Mach to try two entrance animations for the hero. Let me replay each one.

</details>

## What you can ask

Use the command or say it in plain words.

| Command | What it does |
| --- | --- |
| `/mach explore` | Two to four ways to solve one screen, side by side. |
| `/mach animate` | The same design with different motion. Replay each one. |
| `/mach iterate` | Keep one, pick a winner or change a round. The original stays. |
| `/mach compare` | Any rounds you name, next to each other. |
| `/mach review` | A critique against your brief. Nothing changes. |
| `/mach system` | A kept round becomes tokens for you to approve. |
| `/mach build` | A kept round gets a handoff file, then goes into your project. |
| `/mach share` | A read-only link, or a live one that takes comments. |
| `/mach status` | Find a board and read its picks and comments. |
| `/mach brand` | Choose or create the design skill Mach follows. |

## What Mach is for

Mach is for teams working through a UI problem. One person runs it with a coding agent, and anyone can review the board. AI repeats what already exists, so treat each round as a starting point. Your designer still decides what’s good.

## Updating Mach

Run this in the project where you installed Mach with `npx skills`.

```sh
npx skills update mach
```

For a global install, run `npx skills update -g mach` instead. Start a new chat after updating.

If you used `install.mjs`, follow the [local update instructions](docs/setup.md#update-or-remove-mach).

## Make it yours

Mach uses your [brand skill](docs/brands.md) first. Without one, it defaults to [Impeccable](https://impeccable.style/) if installed. Mach also works on its own.

> Use Mach to create a design skill from this project’s components, styles, copy and motion. Show me which files shaped it.

---

[Setup and updates](docs/setup.md) · [Board commands](skills/mach/reference/BOARD.md) · [Agent instructions](skills/mach/SKILL.md)
