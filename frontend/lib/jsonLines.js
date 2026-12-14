/**
 * Helpers for showing a JSON document line by line, and for marking what changed.
 */

/** Key and value used to mark fields left out of a long document. Printed as a bare `…`. */
export const OMIT = "…";

/**
 * Keeps only the given dotted paths of `doc`, marking every level that dropped something
 * with an `…` entry, so a long document can show the subtree that matters.
 */
export function pickDoc(doc, paths) {
  const wanted = {};
  for (const path of paths) {
    let node = wanted;
    for (const key of path.split(".")) node = node[key] ??= {};
  }

  const walk = (source, node) => {
    const result = {};
    let dropped = false;
    for (const key of Object.keys(source)) {
      if (!(key in node)) {
        dropped = true;
      } else {
        const child = node[key];
        const value = source[key];
        const descend =
          Object.keys(child).length > 0 && value && typeof value === "object" && !Array.isArray(value);
        result[key] = descend ? walk(value, child) : value;
      }
    }
    if (dropped) result[OMIT] = OMIT;
    return result;
  };

  return walk(doc, wanted);
}

/**
 * Flattens a value into display lines. `path` is an array of keys (array indexes included),
 * so a line can be compared with the same line of another version of the document.
 */
export function toLines(value) {
  const lines = [];

  const walk = (node, key, path, indent, comma) => {
    const isArray = Array.isArray(node);
    if (node === null || typeof node !== "object") {
      lines.push({ indent, path, key, value: node, comma });
      return;
    }

    const entries = isArray ? node.map((item, i) => [i, item]) : Object.entries(node);
    const [open, close] = isArray ? ["[", "]"] : ["{", "}"];

    if (entries.length === 0) {
      lines.push({ indent, path, key, raw: `${open}${close}`, comma });
      return;
    }

    lines.push({ indent, path, key, raw: open });
    entries.forEach(([childKey, child], i) => {
      const last = i === entries.length - 1;
      if (childKey === OMIT && child === OMIT) {
        lines.push({ indent: indent + 1, path: [...path, OMIT], raw: OMIT, comma: false });
      } else {
        walk(child, isArray ? null : childKey, [...path, childKey], indent + 1, !last);
      }
    });
    lines.push({ indent, path, raw: close, closing: true, comma });
  };

  walk(value, null, [], 0, false);
  return lines;
}

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Paths that are new or different in `after` compared with `before`. A line is "added" when
 * it or any ancestor is in `added`; a changed leaf is in `changed`. Both are sets of
 * `path.join("\u0000")` strings.
 */
export function diffPaths(before, after) {
  const added = new Set();
  const changed = new Set();
  const id = (path) => path.join("\u0000");

  const walk = (b, a, path) => {
    if (a === null || typeof a !== "object") {
      if (!sameValue(b, a)) changed.add(id(path));
      return;
    }
    if (b === undefined || b === null || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) {
      added.add(id(path));
      return;
    }
    const keys = Array.isArray(a) ? a.map((_, i) => i) : Object.keys(a);
    for (const key of keys) {
      const childPath = [...path, key];
      if (!(key in b)) added.add(id(childPath));
      else walk(b[key], a[key], childPath);
    }
  };

  walk(before, after, []);
  return { added, changed };
}

/** Whether a line is marked, given a diff or a list of dotted paths to highlight. */
export function isMarked(line, { diff, highlight }) {
  if (highlight?.length) {
    const dotted = line.path.map(String).join(".");
    return highlight.some((entry) => dotted === entry || dotted.startsWith(`${entry}.`));
  }

  if (!diff) return false;
  const { added, changed } = diff;
  // The whole document is new (there was no "before").
  if (added.has("")) return true;
  for (let i = 1; i <= line.path.length; i += 1) {
    if (added.has(line.path.slice(0, i).join("\u0000"))) return true;
  }
  return !line.closing && changed.has(line.path.join("\u0000"));
}
