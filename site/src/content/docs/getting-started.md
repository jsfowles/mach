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

Mach includes its own design guides. Local boards run in your browser, and you can open the link Mach gives you.

## Try it in your project

Name the page, what you want to decide, and what Mach should preserve.

> Use Mach to show two ways to simplify the signup page. Keep our existing navigation and sign-in options. Use desktop and mobile.

Ask for a change by naming the option and the detail you want to revise.

> Go with 02. Shorten the headline and keep the photo.

Open the [command reference](/docs/commands/) for more examples.

## Update

Run this from the project where you installed Mach, then start a new chat.

```sh
npx skills update mach
```

For a global install, use `npx skills update -g mach`. For a linked install, update the source checkout. If you installed from a checkout, see the [local setup and update instructions](https://github.com/jsfowles/mach/blob/main/docs/setup.md).
