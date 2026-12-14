// Write guard for fable-lecture: every runtime write (out/<id>/, lectures/, series/, atelier/, profile)
// checks here first. Refuses writes inside plugin-fable-lecture/, plugin-fable/, or viz-os home
// (~/.viz-os and $VIZOS_HOME), resolving symlinks, dangling symlinks, and symlink loops. Zero dependencies.
import { realpathSync, lstatSync, readlinkSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SIBLING_FABLE = resolve(PLUGIN, '..', 'plugin-fable');
export class UsageError extends Error {}

/* Where a write to p would actually land: resolves existing prefixes via realpathSync,
   follows dangling symlinks by hand, and reattaches non-existent trailing segments. */
export function realTarget(p) {
  let cur = resolve(String(p));
  const rest = [];
  for (let hops = 0; hops < 64; hops++) {
    try { return join(realpathSync(cur), ...rest); } catch {}
    let st = null;
    try { st = lstatSync(cur); } catch {}
    if (st && st.isSymbolicLink()) {
      cur = resolve(dirname(cur), readlinkSync(cur));
      continue;
    }
    const up = dirname(cur);
    if (up === cur) return join(cur, ...rest);
    rest.unshift(basename(cur));
    cur = up;
  }
  throw new UsageError(`refusing to write to ${p}: its links do not resolve (a loop) | fix: remove the looping link`);
}

const inside = (root, file) => {
  const r = relative(root, file);
  return r === '' || (!r.startsWith('..') && !isAbsolute(r));
};

export function vizosRoots() {
  const roots = [join(homedir(), '.viz-os')];
  if (process.env.VIZOS_HOME) roots.push(resolve(process.env.VIZOS_HOME));
  return roots;
}

export function assertSafeWritePath(targetPath, pluginRoot = PLUGIN) {
  const file = resolve(String(targetPath));
  const real = realTarget(file);
  const via = real === file ? '' : ` -> ${real}`;
  const hits = (root) => {
    const r = resolve(root);
    return inside(r, file) || inside(r, real) || inside(realTarget(r), real);
  };
  if (hits(pluginRoot)) {
    throw new UsageError(`refusing to write inside the plugin folder (${file}${via}) | fix: work in your own project folder (cd there, or --dir <project>); the plugin is read-only`);
  }
  if (hits(SIBLING_FABLE)) {
    throw new UsageError(`refusing to write inside plugin-fable (${file}${via}) | fix: plugin-fable is read-only`);
  }
  for (const vz of vizosRoots()) {
    if (hits(vz)) {
      throw new UsageError(`refusing to write inside the viz-os home (${file}${via}): viz-os files are read-only here | fix: pick a path outside ${vz}`);
    }
  }
  return real;
}

export function assertSafeTree(dir, pluginRoot = PLUGIN) {
  assertSafeWritePath(dir, pluginRoot);
  const walk = (d, depth) => {
    let list = [];
    try { list = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const f = join(d, e.name);
      if (e.isSymbolicLink()) assertSafeWritePath(f, pluginRoot);
      else if (e.isDirectory() && depth < 4) walk(f, depth + 1);
    }
  };
  walk(dir, 0);
}
