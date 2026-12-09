// The one write guard: every runtime write (out/<id>/ and its run.jsonl, films/, series/, atelier/harvest/, field notes,
// the learner profile) asks here first. A destination is refused when it is, or resolves to, a place inside the plugin
// folder or inside the viz-os home (~/.viz-os, and $VIZOS_HOME when set). "Resolves to" follows symbolic links: the
// deepest folder that exists is resolved with realpathSync, a link that points at nothing yet is followed by hand, and
// the rest of the path is put back. Zero dependencies. Nothing here writes.
import { realpathSync, lstatSync, readlinkSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export class UsageError extends Error {}   /* bin/fable prints it and exits 2 */

/* where a write to p would really land: links resolved, parts that do not exist yet kept as they are */
export function realTarget(p) {
  let cur = resolve(String(p)), rest = [];
  for (let hops = 0; hops < 64; hops++) {
    try { return join(realpathSync(cur), ...rest); } catch {}
    let st = null;
    try { st = lstatSync(cur); } catch {}
    if (st && st.isSymbolicLink()) { cur = resolve(dirname(cur), readlinkSync(cur)); continue; }   /* a link to nothing yet: a write would create its target */
    const up = dirname(cur);
    if (up === cur) return join(cur, ...rest);
    rest.unshift(basename(cur)); cur = up;
  }
  throw new UsageError(`refusing to write to ${p}: its links do not resolve (a loop) | fix: remove the looping link`);
}
const inside = (root, file) => { const r = relative(root, file); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };
export function vizosRoots() {
  const roots = [join(homedir(), '.viz-os')];
  if (process.env.VIZOS_HOME) roots.push(resolve(process.env.VIZOS_HOME));
  return roots;
}

/* throws UsageError (exit 2) when a write to targetPath would land inside the plugin folder or the viz-os home */
export function assertSafeWritePath(targetPath, pluginRoot = PLUGIN) {
  const file = resolve(String(targetPath)), real = realTarget(file), via = real === file ? '' : ` -> ${real}`;
  const hits = (root) => { const r = resolve(root); return inside(r, file) || inside(r, real) || inside(realTarget(r), real); };
  if (hits(pluginRoot)) throw new UsageError(`refusing to write inside the plugin folder (${file}${via}) | fix: work in your own project folder (cd there, or --dir <project>); the plugin is read-only`);
  for (const vz of vizosRoots()) if (hits(vz)) throw new UsageError(`refusing to write inside the viz-os home (${file}${via}): viz-os files are read-only here | fix: pick a path outside ${vz}`);
  return real;
}

/* a folder fable writes many files into (out/<id>/): the folder itself, then every link already inside it (a file or a
   folder that is a symbolic link must not lead into a protected place). Real folders are walked; links are not followed. */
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
