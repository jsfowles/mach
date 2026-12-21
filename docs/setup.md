# Mach setup and updates

For a new install, follow [Install Mach](../README.md#install-mach). If you already installed Mach with the Skills CLI, skip the local installer.

## Try Mach from a checkout

From the root of a cloned Mach repo, run the demo without installing a skill.

```sh
node cli/mach.mjs demo
```

Run `node cli/mach.mjs help` for board commands or `node cli/mach.mjs doctor` to check your setup.

## Install from a checkout

Use this alternative if you want to copy Mach from a local checkout into both Codex and Claude Code.

```sh
node install.mjs
```

- Add `--codex` or `--claude` to choose one app.
- Add `--demo` to open the example board after installation.
- Codex uses `~/.agents/skills/mach`. Claude Code uses `~/.claude/skills/mach` or the skills directory under `CLAUDE_CONFIG_DIR`.
- The installer adds the optional `mock` shortcut only where the name is free. If you already have a different Mock skill, ask for Mach by name.

For another agent with local file access and Node.js 22 or newer, copy the entire [Mach skill folder](../skills/mach/) into its skills directory.

## Board files

Mach serves previews locally. Open the link in your own browser. No extra design skills, API keys or browser downloads are required.

Each project keeps its own boards in a `.mocks/` folder at its root. Git worktrees share the boards in the main checkout. Mach refuses to start a board anywhere else, and a board's menu shows only the boards from its project. The local index and demo live under `~/.mocks`. Set `MOCK_HOME` to keep a separate index and demo. Rerunning the demo preserves feedback. Only serve trusted HTML and assets. Keep secrets out of boards.

## Update or remove Mach

Mach checks GitHub in the background at most once a day. It announces each new version once and reminds you weekly until you update. Set `MACH_NO_UPDATE_CHECK=1` to skip the check. Mach also skips it when `CI` is set.

For linked installs, update the source checkout. For copied installs, move the old `mach` folder outside the skills directory before reinstalling. The local installer refuses to replace a different copy. Start a fresh chat after changes.

A running hub can still use the previous version. Check `doctor` and `list` first. The `stop` command pauses **all** boards on that hub. Once everyone is done, stop it and use `serve <board-folder>` or `demo` to reopen. See the [board reference](../skills/mach/reference/BOARD.md) for recovery.

To uninstall, remove the installed Mach skill and only the shortcuts you created with it. Your board files stay in place.
