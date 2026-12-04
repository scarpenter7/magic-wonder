/**
 * A small difference between two plain JSON values, so that a state kept beside another (a turn's start, kept with
 * the game as it stands now, G64) costs only what changed between them.
 *
 * `diff(base, target)` gives a patch; `patch(base, d)` gives back a value equal to `target`. Neither touches `base`.
 * A patch is `{ "=": value }` for a value taken whole, or `{ "~": { key: patch, ... }, "-": [keys gone] }` for an
 * object or array of which only some entries changed. Equal values give `null`.
 */
export type Delta = { '=': unknown } | { '~'?: Record<string, Delta>; '-'?: string[]; n?: number } | null;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

export function diff(base: unknown, target: unknown): Delta {
  if (base === target) return null;
  if (!isObj(base) || !isObj(target) || Array.isArray(base) !== Array.isArray(target)) return { '=': target };
  const changed: Record<string, Delta> = {};
  const gone: string[] = [];
  let any = false;
  if (Array.isArray(base) && Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      const d = i < base.length ? diff(base[i], target[i]) : { '=': target[i] };
      if (d) { changed[i] = d; any = true; }
    }
    if (!any && base.length === target.length) return null;
    const out = { '~': changed, n: target.length };
    // Worth it only when it is smaller than the array itself.
    return JSON.stringify(out).length < JSON.stringify(target).length ? out : { '=': target };
  }
  for (const k of Object.keys(target)) {
    const d = k in base ? diff(base[k], target[k]) : { '=': target[k] };
    if (d) { changed[k] = d; any = true; }
  }
  for (const k of Object.keys(base)) if (!(k in target)) gone.push(k);
  if (!any && !gone.length) return null;
  return { ...(any ? { '~': changed } : {}), ...(gone.length ? { '-': gone } : {}) };
}

export function patch<T>(base: T, d: Delta): T {
  return apply(structuredClone(base), d) as T;
}

/** Applies a patch to a value that may be changed in place; returns the result. */
function apply(into: unknown, d: Delta): unknown {
  if (d === null) return into;
  if ('=' in d) return structuredClone(d['=']);
  const out = (isObj(into) ? into : {}) as Record<string, unknown>;
  const n = (d as { n?: number }).n;
  if (Array.isArray(out) && typeof n === 'number') out.length = n;
  for (const [k, sub] of Object.entries((d as { '~'?: Record<string, Delta> })['~'] ?? {})) out[k] = apply(out[k], sub);
  for (const k of (d as { '-'?: string[] })['-'] ?? []) delete out[k];
  return out;
}
