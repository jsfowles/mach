---
title: Getting started
description: Install Mach, open the example board, and try it in your project.
order: 2
---

## Install

Run this in your project with Node.js 22 or newer and Git. Choose your agent when prompted.

```sh
npx skills add jsfowles/mach --skill mach
```

Start a new chat in that project and ask for the demo.

> Use Mach to start the example board and send me the link.

## Try the example

Open the **Board** link. The Listening Room example shows two layouts for the same event.

1. Open a preview and try **Reserve a seat**. The reservation is simulated.
2. Press <kbd>Esc</kbd> or tap **Fit** to return. Open **+1 earlier** on option 01 to see how the time changed.
3. Use **Cut** to hide a design. Try **Undo** right away, or open the cut count and choose **Restore** later.

Ask for a revision in the same chat.

> Go with 02. Make the start time easier to spot.

## Try it in your project

Name the page, what you want to decide, and what Mach should preserve.

> Use Mach to show two ways to simplify the signup page. Keep our existing navigation and sign-in options. Use desktop and mobile.

Select the **Mach logo** to see the newest mock from each board, including boards from other worktrees of the same repo. The **Latest** label marks the most recent visible mock.

Open the [command reference](/docs/commands/) for more examples.

## Update

Run this from the project where you installed Mach, then start a new chat.

```sh
npx skills update mach
```

For a global install, use `npx skills update -g mach`. For a linked install, update the source checkout. If you installed from a checkout, see the [local setup and update instructions](https://github.com/jsfowles/mach/blob/main/docs/setup.md).
