<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/mach-dark.svg">
    <img src="skills/mach/board/mach.svg" width="220" alt="Mach">
  </picture>
</p>

<p align="center">
  <strong>Explore UI ideas at Mach speed.</strong><br>
  Compare live mockups side by side. Ask for changes in chat.
</p>

<p align="center">
  <a href="https://mach.jsfowles.com">mach.jsfowles.com</a> &nbsp;·&nbsp;
  <a href="#install-mach">Install</a> &nbsp;·&nbsp;
  <a href="docs/brands.md">Use your brand</a> &nbsp;·&nbsp;
  <a href="skills/mach/reference/share.md">Share a board</a>
</p>

## Install Mach

Run this in your project with Node.js 22+ and Git. Choose your agent when prompted.

```sh
npx skills add jsfowles/mach --skill mach
```

Start a new chat and try this prompt.

> Use Mach to start the example board and send me the link.

## Try the board

1. Open the **Board** link. Try **Reserve a seat** in either preview. The reservation is simulated.
2. Press <kbd>Esc</kbd> or tap **Fit** to return to the board.
3. Use **Cut** to hide a design. Choose **Undo** right away, or open the cut count and choose **Restore** later.

To revise a design, tell your agent which option you want and what to change.

> Go with 02. Make the start time easier to spot.

Open **+1 earlier** on option 01 to compare its previous round.

<details>
<summary><strong>Prompts to try next</strong></summary>

**Explore your own project**

> Use Mach to show two ways to simplify our signup page. Reuse our styles and leave the app unchanged.

**Compare motion**

> Use Mach to try two entrance animations for the hero. Let me replay each one.

</details>

When you start your own project, choose desktop, mobile or both. Mach remembers that choice. Ask for tablet whenever you need it.

Each project stores boards in its `.mocks` folder. Git worktrees share those boards. Open the board title to switch between them.

## What you can ask

Use the command or say it in plain words.

| Command | What it does |
| --- | --- |
| `/mach explore` | Two to four ways to solve one screen, side by side. |
| `/mach animate` | The same design with different motion. Replay each one. |
| `/mach iterate` | Keep one, pick a winner or change a round. The original stays. |
| `/mach compare` | Any rounds you name, next to each other. |
| `/mach review` | The smallest check that answers your design question. |
| `/mach draw` | A diagram of how something works. |
| `/mach system` | A kept round becomes tokens for you to approve. |
| `/mach build` | A kept round gets a handoff file, then goes into your project. |
| `/mach share` | A read-only snapshot or a live view of the board. |
| `/mach status` | Find a board and see which rounds changed. |
| `/mach brand` | Choose or create the design skill Mach follows. |

### Creative directions

Use a direction on its own, like `/mach fun 02`, or ask for alternatives with `/mach explore boost, soften and wildcard for the event page`.

| Command | What it does |
| --- | --- |
| `/mach boost` | Make the most important element stand out. |
| `/mach soften` | Calm the design while keeping actions clear. |
| `/mach fun` | Add a playful touch to the words, artwork or interaction. |
| `/mach wildcard` | Try an unexpected layout or interaction for the same task. |

### Review a design

> /mach review 02/3 on a phone. Can someone find the cancellation fee for tomorrow’s appointment and show what proves the amount?

[Mach starts with the evidence it has](skills/mach/reference/review.md#choose-the-smallest-check). For a full review, it walks through the task with fresh neutral agents and critiques the layout. It tries a competing design when you ask or when the comparison could change the recommendation.

Ask for [`/mach review walkthrough`](skills/mach/reference/walkthrough.md) to run the browser task alone, or for a focused critique to use the available design evidence.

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

Mach includes its own [design guides](skills/mach/reference/DESIGN.md). It follows your project and [brand skill](docs/brands.md) first. [UX reasoning](skills/mach/reference/ux-reasoning.md) applies across designs, revisions and reviews. Ask for onboarding, an empty state or a simpler flow in plain language.

> Use Mach to create a design skill from this project’s components, styles, copy and motion. Show me which files shaped it.

---

[Setup and updates](docs/setup.md) · [Board commands](skills/mach/reference/BOARD.md) · [Agent instructions](skills/mach/SKILL.md)
