import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const inspect = (path) => lstatSync(path, { throwIfNoEntry: false });
const usage = 'Usage: brand [name | init <name> [files...] | use <name>]';
const validName = (name) => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64 ||
      ['mach', 'mock', 'init', 'use'].includes(name)) {
    throw new Error('Use a short skill name such as studio-design (lowercase letters, digits and single hyphens).');
  }
  return name;
};

const projectRoot = () => {
  const cwd = process.cwd();
  for (let dir = cwd; dir !== homedir() && dir !== dirname(dir); dir = dirname(dir)) {
    if (inspect(join(dir, '.mach')) || existsSync(join(dir, '.git'))) return dir;
  }
  return cwd;
};

const projectHosts = (root) => ['.agents', '.claude', '.codex'].map((dir) => join(root, dir));

// Names are hints for the agent. Only an explicit choice selects a guide.
const candidates = (root) => {
  const names = new Set();
  for (const host of projectHosts(root)) {
    const dir = join(host, 'skills');
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      if (name.length > 64 || !/^([a-z0-9]+-)*(brand|design|marketing)$/.test(name)) continue;
      try {
        if (statSync(join(dir, name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()) names.add(name);
      } catch {
        // A broken link should not hide other candidates.
      }
      if (names.size === 6) return [...names];
    }
  }
  return [...names];
};

// Only compare separate copies. Two identical entry files can load different design rules.
const sameGuides = (paths) => {
  const dirs = paths.map((path) => dirname(path));
  const names = new Set();
  for (const dir of dirs) {
    for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (item.isSymbolicLink()) return false;
      if (item.isFile() && item.name.endsWith('.md')) names.add(join(item.parentPath, item.name).slice(dir.length + 1));
    }
  }
  for (const name of names) {
    const files = dirs.map((dir) => join(dir, name));
    if (!files.every((file) => inspect(file)?.isFile())) return false;
    const first = readFileSync(files[0]);
    if (files.slice(1).some((file) => !readFileSync(file).equals(first))) return false;
  }
  return true;
};

// A cache can outlive a plugin. Check the host's active version only on a cache hit.
const folders = (root) => readdirSync(root, { withFileTypes: true })
  .filter((item) => item.isDirectory()).map((item) => join(root, item.name));

const plugins = (host, home, name) => {
  const cache = join(home, 'plugins', 'cache');
  if (!existsSync(cache)) return [];
  const candidates = folders(cache).flatMap(folders).flatMap(folders)
    .filter((dir) => existsSync(join(dir, 'skills', name, 'SKILL.md')));
  if (!candidates.length) return [];

  let list;
  try {
    list = JSON.parse(execFileSync(host, ['plugin', 'list', '--json'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000,
    }));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error(`Cannot verify ${name} in ${host}. Check ${host} plugin list --json or supply the skill path.`);
  }
  const installed = host === 'claude' ? list : list.installed;
  const active = installed.filter((item) => item.enabled);
  return candidates.filter((dir) => active.some((item) => {
    if (host === 'claude') {
      return item.installPath && existsSync(item.installPath) && realpathSync(item.installPath) === realpathSync(dir);
    }
    return item.version && dir === join(cache, item.marketplaceName, item.name, item.version);
  }));
};

const find = (root, name) => {
  const personal = [
    join(homedir(), '.agents'),
    resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')),
    resolve(process.env.CODEX_HOME || join(homedir(), '.codex')),
  ];
  const marketplace = () => [...plugins('claude', personal[1], name), ...plugins('codex', personal[2], name)];
  for (const lookup of [() => projectHosts(root), () => personal, marketplace]) {
    const group = lookup();
    const paths = group.map((base) => join(base, 'skills', name, 'SKILL.md')).filter(existsSync);
    const matches = [...new Set(paths.map((path) => realpathSync(path)))];
    if (!matches.length) continue;
    for (const path of matches) {
      const file = statSync(path);
      if (!file.isFile() || !file.size) throw new Error(`Invalid brand skill at ${path}. Supply a nonempty SKILL.md file.`);
    }
    if (matches.length > 1 && !sameGuides(matches)) {
      throw new Error(`Conflicting copies of ${name}. Choose the intended file before proceeding:\n${matches.join('\n')}`);
    }
    return matches[0];
  }
  throw new Error(`Cannot find ${name}. Install the skill, supply its SKILL.md or run brand init ${name}.`);
};

const ensureLocalDir = (root, ...parts) => {
  let dir = root;
  for (const part of parts) {
    dir = join(dir, part);
    const entry = inspect(dir);
    if (!entry) mkdirSync(dir);
    else if (!entry.isDirectory()) throw new Error(`Expected a local directory at ${dir}. No links allowed when writing.`);
  }
  return dir;
};

// Store portable references only. Validate every segment before writing the skill or pin.
const projectSources = (root, files) => {
  if (!files.length) return 'Identify a representative page and trace its components and tokens before using this starter.';
  const paths = new Set();
  for (const file of files) {
    const parts = file.replaceAll('\\', '/').replace(/^\.\//, '').split('/');
    const invalid = new Error(`Expected a project-relative source file without links: ${file}`);
    let path = root;
    for (const [i, part] of parts.entries()) {
      if (!part || part === '.' || part === '..' || /[:`\p{Cc}]/u.test(part)) throw invalid;
      path = join(path, part);
      const entry = inspect(path);
      if (i === parts.length - 1 ? !entry?.isFile() : !entry?.isDirectory()) throw invalid;
    }
    paths.add(parts.join('/'));
  }
  return [...paths].map((path) => '- `' + path + '`').join('\n');
};

const makeSkill = (root, name, sources) => {
  const folder = join(ensureLocalDir(root, '.agents', 'skills'), name);
  const template = readFileSync(new URL('./brand-template.md', import.meta.url), 'utf8');
  mkdirSync(folder);
  const path = join(folder, 'SKILL.md');
  writeFileSync(path, template.replaceAll('{{name}}', name).replace('{{sources}}', () => sources), { flag: 'wx' });
  return path;
};

export const sections = (guide) => {
  if (!isAbsolute(guide)) return;
  const text = readFileSync(guide, 'utf8');
  if (text.length < 3000) return;
  const lines = text.split(/\r?\n/);
  const headings = [];
  let fence;
  lines.forEach((line, i) => {
    if (fence) {
      if (fence.test(line)) fence = null;
      return;
    }
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (marker) fence = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$');
    const title = line.match(/^##\s+(.+)/)?.[1];
    if (title) headings.push({ title: title.slice(0, 50), start: i + 1 });
  });
  if (!headings.length) return;
  const ranges = headings.map(({ title, start }, i) =>
    start + '-' + ((headings[i + 1]?.start ?? lines.length + 1) - 1) + ' ' + title);
  if (headings[0].start > 1) ranges.unshift('1-' + (headings[0].start - 1) + ' Intro');
  return ranges.slice(0, 16).join(' | ') + (ranges.length > 16 ? ' | …' : '');
};

export const brand = (args) => {
  const [action, value, ...files] = args;
  const save = action === 'use' || action === 'init';
  if (save && !value) throw new Error(usage);
  if (action !== 'init' && args.length > (save ? 2 : 1)) throw new Error(usage);
  const root = projectRoot();
  const pin = join(root, '.mach', 'brand');
  const entry = inspect(pin);
  if (entry && (!entry.isFile() || entry.nlink !== 1 || entry.size > 128)) throw new Error(`Invalid project selection: ${pin}`);
  if (!action && !entry) {
    const names = candidates(root);
    const hint = names.length ? ' Project candidates (verify fit): ' + names.join(', ') + '.' : '';
    return 'No project brand selected.' + hint + ' Use a matching brand skill first, then Impeccable if available, otherwise Mach’s design guide.';
  }
  const name = validName(save ? value : action ?? readFileSync(pin, 'utf8').trim());
  if (!save) return find(root, name);
  if (root === homedir() || root === dirname(root)) throw new Error('Run brand setup inside a project.');
  if (action === 'init') {
    for (const base of projectHosts(root)) {
      const folder = join(base, 'skills', name);
      if (inspect(folder)) throw new Error(`Already exists: ${folder}. Use brand use ${name} instead.`);
    }
  }
  const path = action === 'use' ? find(root, name) : undefined;
  if (entry) validName(readFileSync(pin, 'utf8').trim());
  const sources = action === 'init' ? projectSources(root, files) : null;
  ensureLocalDir(root, '.mach');
  const file = path ?? makeSkill(root, name, sources);
  writeFileSync(pin, name + '\n', { flag: entry ? 'w' : 'wx' });
  return `Selected ${name} in ${pin}\n${file}`;
};
