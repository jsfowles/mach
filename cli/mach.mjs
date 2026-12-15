#!/usr/bin/env node
const command = process.argv[2];
if (command === 'install') {
  process.argv.splice(2, 1);
  await import('../install.mjs');
} else {
  if (!command || ['--help', 'help'].includes(command)) {
    console.log('Mach 1.0\n  mach install [--codex | --claude] [--demo]\n  mach brand init <name> [files...] | use <name>\n  mach demo | doctor | list\n');
    process.argv[2] = 'help';
  }
  await import('../skills/mach/board/mock.mjs');
}
