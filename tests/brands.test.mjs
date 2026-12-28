import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { files, source } from '../skills/mach/manifest.mjs';

const read = (file) => readFileSync(file, 'utf8');
const put = (file, body) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
  return file;
};
const root = join(source, '../..');
const example = read(join(root, 'docs/listening-room.md'));
const setup = (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'mach profile ')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = join(home, 'project');
  mkdirSync(join(project, '.git'), { recursive: true });
  const env = {
    HOME: home, USERPROFILE: home, CODEX_HOME: join(home, 'codex'), CLAUDE_CONFIG_DIR: join(home, 'custom claude'),
    MOCK_HOME: join(home, 'boards'),
  };
  const run = (cwd, ...args) => execFileSync(process.execPath, args, { env, cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  const cli = join(root, 'cli/mach.mjs');
  const brand = (...args) => run(project, cli, 'brand', ...args);
  const pin = join(project, '.mach/brand');
  const local = join(project, '.agents/skills');
  return { home, project, pin, local, run, cli, brand, env };
};

test('the standalone skill matches its install manifest and every local guide is included', () => {
  const actual = readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(source.length + 1).replaceAll('\\', '/'));
  assert.deepEqual(actual.sort(), [...files].sort());
  for (const file of files.filter((path) => path.endsWith('.md'))) {
    const path = join(source, file);
    for (const [, link] of read(path).matchAll(/\]\(([^)#]+)(?:#[^)]+)?\)/g)) {
      if (!link.includes('://')) assert.ok(existsSync(join(dirname(path), link)), file + ' -> ' + link);
    }
  }
});

test('a clean install runs without a brand, preserves an old mock and makes a shortcut for the other host', (t) => {
  const { home, project, run, cli, env } = setup(t);
  const old = put(join(home, '.agents/skills/mock/SKILL.md'), 'custom');
  run(project, cli, 'install');
  assert.equal(read(old), 'custom');
  assert.match(read(join(env.CLAUDE_CONFIG_DIR, 'skills/mock/SKILL.md')), /\.\.\/mach\/SKILL.md/);
  for (const host of [join(home, '.agents'), env.CLAUDE_CONFIG_DIR]) {
    const command = join(host, 'skills/mach/board/mock.mjs');
    assert.match(run(project, command, 'brand'), /^No project brand/);
  }
  assert.ok(!existsSync(join(project, '.mach')));
  assert.ok(!existsSync(env.MOCK_HOME));
});

test('a starter selects a project skill, works in subfolders and preserves customizations on repeat', (t) => {
  const { project, pin, local, run, cli, brand } = setup(t);
  const child = join(project, 'src');
  mkdirSync(child);
  run(child, cli, 'brand', 'init', 'studio-design');
  const file = join(local, 'studio-design/SKILL.md');
  assert.equal(read(pin), 'studio-design\n');
  assert.equal(brand(), file);
  assert.match(read(file), /name: studio-design\n/);
  assert.doesNotMatch(read(file), /\{\{name\}\}/);
  put(file, 'approved changes');
  assert.throws(() => brand('init', 'studio-design'), /Already exists/);
  assert.equal(read(file), 'approved changes');
  assert.equal(run(child, cli, 'brand'), file);
  mkdirSync(join(child, '.git'));
  assert.match(run(child, cli, 'brand'), /^No project brand/);
});

test('brand init cites inspected example files once without copying content or claiming motion guidance', (t) => {
  const { project, brand } = setup(t);
  const paths = ['01.html', 'room.css', 'system/tokens.css', 'room.js'];
  for (const path of paths) put(join(project, path), read(join(source, 'example', path)));
  assert.match(brand(), /matching brand skill first, then Mach’s built-in design guides/);
  brand('init', 'venue', ...paths, './room.css');
  const guide = read(brand());
  assert.deepEqual(guide.split('\n').filter((line) => line.startsWith('- `')), paths.map((path) => `- \`${path}\``));
  assert.ok(!guide.includes(project));
  assert.doesNotMatch(guide, /#f9f4e7|Seat reserved|Animate|\{\{sources\}\}/);
});

test('invalid project sources leave no partial skill and preserve the previous selection', (t) => {
  const { project, home, brand, local, pin } = setup(t);
  brand('init', 'saved');
  const outside = put(join(home, 'outside.css'), 'private');
  symlinkSync(home, join(project, 'linked'), 'dir');
  symlinkSync(outside, join(project, 'shortcut.css'));
  for (const file of ['missing.css', '../outside.css', outside, 'linked/outside.css', 'shortcut.css', '.agents']) {
    assert.throws(() => brand('init', 'new-design', file), /project-relative source/);
    assert.ok(!existsSync(join(local, 'new-design')));
    assert.equal(read(pin), 'saved\n');
  }
});

test('a one-off brand and a separate subproject cannot change the saved brand', (t) => {
  const { project, pin, local, run, cli, brand, env } = setup(t);
  const venue = put(join(local, 'listening-room-design/SKILL.md'), example);
  const other = put(join(env.CODEX_HOME, 'skills/other/SKILL.md'), 'other');
  brand('use', 'listening-room-design');
  assert.equal(brand('other'), other);
  assert.equal(brand(), venue);
  const child = join(project, 'second');
  mkdirSync(join(child, '.mach'), { recursive: true });
  run(child, cli, 'brand', 'use', 'other');
  assert.equal(run(child, cli, 'brand'), other);
  assert.equal(read(pin), 'listening-room-design\n');
  assert.equal(brand(), venue);
});

test('same-file links work, conflicting personal copies fail and project skills take precedence', (t) => {
  const { home, local, brand, env } = setup(t);
  const shared = put(join(home, '.agents/skills/studio/SKILL.md'), 'shared');
  mkdirSync(join(env.CLAUDE_CONFIG_DIR, 'skills'), { recursive: true });
  symlinkSync(dirname(shared), join(env.CLAUDE_CONFIG_DIR, 'skills/studio'), 'dir');
  brand('use', 'studio');
  assert.equal(brand(), shared);
  put(join(env.CODEX_HOME, 'skills/studio/SKILL.md'), 'different');
  assert.throws(() => brand(), /Conflicting copies/);
  const override = put(join(local, 'studio/SKILL.md'), 'override');
  assert.equal(brand(), override);
});

test('missing or invalid selections never silently use a different brand or replace a valid pin', (t) => {
  const { pin, local, brand } = setup(t);
  brand('init', 'studio');
  for (const name of ['../elsewhere', 'a/b', 'mach', 'mock', 'a--b', 'x'.repeat(65)]) {
    assert.throws(() => brand('init', name), /short skill name/);
  }
  assert.throws(() => brand('use', 'missing'), /Cannot find missing/);
  assert.equal(read(pin), 'studio\n');
  put(pin, 'missing\n');
  assert.throws(() => brand(), /Cannot find missing/);
  put(join(local, 'missing/SKILL.md'), '');
  assert.throws(() => brand(), /Invalid brand skill/);
  put(pin, '../../../outside');
  assert.throws(() => brand(), /short skill name/);
});

test('brand setup refuses linked destinations and never overwrites another file', (t) => {
  const { project, home, pin, brand } = setup(t);
  symlinkSync(home, join(project, '.agents'), 'dir');
  assert.throws(() => brand('init', 'studio'), /No links/);
  assert.ok(!existsSync(join(home, 'skills')));
  const other = put(join(home, 'important'), 'original');
  symlinkSync(other, pin);
  assert.throws(() => brand('init', 'studio'), /Invalid project selection/);
  assert.equal(read(other), 'original');
});

test('init respects existing skills under every project host and leaves the previous selection intact', (t) => {
  const { project, pin, local, brand } = setup(t);
  brand('init', 'saved');
  for (const host of ['claude', 'codex']) {
    const name = host + '-design';
    const skill = put(join(project, '.' + host, 'skills', name, 'SKILL.md'), 'existing');
    assert.throws(() => brand('init', name), /Already exists/);
    assert.equal(read(pin), 'saved\n');
    assert.equal(read(skill), 'existing');
    assert.ok(!existsSync(join(local, name)));
    assert.equal(brand(name), skill);
  }
});

test('matching entry files must agree on the linked guides in separate copies', (t) => {
  const { project, local, brand } = setup(t);
  const first = join(local, 'studio');
  const second = join(project, '.claude/skills/studio');
  for (const dir of [first, second]) {
    put(join(dir, 'SKILL.md'), 'Read [brand](reference/brand.md)');
    put(join(dir, 'reference/brand.md'), 'blue');
  }
  brand('use', 'studio');
  assert.equal(brand(), join(first, 'SKILL.md'));
  put(join(second, 'reference/brand.md'), 'gray');
  assert.throws(() => brand(), /Conflicting copies/);
});

test('marketplace lookup follows enabled versions, detects conflicts and defers to local skills', (t) => {
  const { env, home, brand, local } = setup(t);
  env.PATH = join(home, 'bin');
  const install = (base, version, text) =>
    put(join(base, 'plugins/cache/team/marketing', version, 'skills/studio-design/SKILL.md'), text);
  const list = (host, result) => {
    const bin = put(join(env.PATH, host), `#!/bin/sh
[ "$*" = "plugin list --json" ] || exit 1
echo '${JSON.stringify(result)}'
`);
    chmodSync(bin, 0o755);
  };
  const old = install(env.CODEX_HOME, '1', 'old');
  const current = install(env.CODEX_HOME, '2', 'current');
  const plugin = { marketplaceName: 'team', name: 'marketing', version: '2', enabled: true };
  list('codex', { installed: [plugin] });
  brand('use', 'studio-design');
  assert.equal(brand(), current);
  list('codex', { installed: [{ ...plugin, version: '1' }] });
  assert.equal(brand(), old);
  const other = install(env.CLAUDE_CONFIG_DIR, '3', 'other');
  const claude = { enabled: true, projectEnabled: false, installPath: join(env.CLAUDE_CONFIG_DIR, 'plugins/cache/team/marketing/3') };
  assert.equal(brand(), old, 'a stale cache without a CLI cannot mask the active host');
  list('claude', [claude]);
  assert.throws(() => brand(), /Conflicting copies/);
  list('codex', { installed: [{ ...plugin, enabled: false }] });
  assert.equal(brand(), other);
  list('claude', [{ ...claude, enabled: false }]);
  assert.throws(() => brand(), /Cannot find/);
  list('claude', [claude]);
  const personal = put(join(home, '.agents/skills/studio-design/SKILL.md'), 'personal');
  assert.equal(brand(), personal);
  const project = put(join(local, 'studio-design/SKILL.md'), 'project');
  assert.equal(brand(), project);
});

test('unselected projects surface local design candidates without loading or selecting them', (t) => {
  const { project, local, pin, brand, cli, run, env } = setup(t);
  env.MACH_NO_UPDATE_CHECK = '1';
  put(join(local, 'room-design/SKILL.md'), 'Private rules');
  put(join(project, '.claude/skills/room-marketing/SKILL.md'), 'Other rules');
  put(join(local, 'installer/SKILL.md'), 'Unrelated');
  put(join(local, 'empty-design/README.md'), 'No skill');
  const dir = join(project, '.mocks', 'room');
  const start = (...args) => run(project, cli, 'start', dir, '--local', ...args);
  const out = start('--title', 'Room', '--brief', 'Choose a seat', '--view', 'desktop');
  assert.match(out, /No project brand selected/);
  assert.match(out, /room-design/);
  assert.match(out, /room-marketing/);
  assert.doesNotMatch(out, /Private rules|Other rules|installer|empty-design/);
  assert.doesNotMatch(start('--no-brand'), /room-design|room-marketing/);
  assert.doesNotMatch(start('--brand', 'room-design'), /room-marketing/);
  assert.ok(!existsSync(pin));
  brand('use', 'room-marketing');
  assert.doesNotMatch(start(), /room-design/);
});

test('start uses the selected design skill without changing it or overwriting an existing board', (t) => {
  const { project, pin, local, run, cli, brand, env } = setup(t);
  env.MACH_NO_UPDATE_CHECK = '1';
  const guide = put(join(local, 'room-design/SKILL.md'), example);
  brand('use', 'room-design');
  const dir = join(project, '.mocks', 'room');
  const start = (...args) => run(project, cli, 'start', dir, '--local', ...args);
  assert.match(start('--title', 'Room', '--brief', 'Choose a seat', '--view', 'desktop'), /room-design\/SKILL.md/);
  assert.equal(read(guide), example);
  put(guide, ['# Room', 'Always follow these rules', '## Layout', 'a'.repeat(3100), '```md', '## Sample', '```', '## Motion', 'Timing'].join('\n'));
  const indexed = start();
  assert.ok(indexed.includes('Sections: 1-2 Intro | 3-7 Layout | 8-9 Motion'));
  assert.doesNotMatch(indexed, /Sample|aaaaaa|Timing/);
  assert.ok(!existsSync(join(dir, 'system')));
  assert.throws(() => start('--title', 'Replace', '--brief', 'Overwrite'), /already exists/);
  assert.match(start('--no-brand'), /Choose a seat/);
  assert.doesNotMatch(start('--no-brand'), /room-design/);
  assert.throws(() => start('--brand', 'missing-skill'));
  assert.equal(read(pin).trim(), 'room-design');
});
