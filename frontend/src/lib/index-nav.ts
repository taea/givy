/**
 * Parse an INDEX.md-style table of contents into a category tree for the
 * sidebar navigation.
 *
 * Headings (`#`..`######`) become categories (nested by level) and every
 * relative Markdown link under a heading becomes an item of that category.
 * Link targets are resolved against the directory of the index file so the
 * resulting paths are repository-relative.
 */

/** A single navigable file in the index. */
export interface NavItem {
  label: string;
  path: string;
}

/** A category (heading) in the index with its links and sub-categories. */
export interface NavSection {
  /** Stable key derived from the heading chain, used for open/close state. */
  key: string;
  title: string;
  level: number;
  items: NavItem[];
  children: NavSection[];
}

/** Repository-relative paths probed (in order) for a navigation index. */
export const NAV_INDEX_CANDIDATES = ["wiki/INDEX.md", "memory/wiki/INDEX.md"];

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LINK_RE = /(!?)\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

/** Normalize a slash-separated path, resolving `.` and `..` segments. */
export function normalizePath(path: string): string {
  const out: string[] = [];
  for (const seg of path.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return out.join("/");
}

/** Resolve a link target relative to the directory of `fromFile`. */
export function resolveLink(fromFile: string, target: string): string | null {
  if (!target || target.startsWith("#")) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) return null;
  let t = target.split("#")[0].split("?")[0];
  try {
    t = decodeURIComponent(t);
  } catch {
    // keep the raw target when it is not valid percent-encoding
  }
  if (t.startsWith("/")) return normalizePath(t);
  const dir = fromFile.includes("/") ? fromFile.slice(0, fromFile.lastIndexOf("/")) : "";
  return normalizePath(dir ? `${dir}/${t}` : t);
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\*\*|__|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\/(?=\s|$)/g, "")
    .trim();
}

function stripNoise(markdown: string): string {
  return markdown
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
}

function prune(sections: NavSection[]): NavSection[] {
  const kept: NavSection[] = [];
  for (const s of sections) {
    s.children = prune(s.children);
    if (s.items.length > 0 || s.children.length > 0) kept.push(s);
  }
  return kept;
}

/**
 * Parse the index markdown. Returns the top-level sections; when the
 * document starts with a single `#` heading, that heading is returned as the
 * only root and all `##` headings become its children.
 */
export function parseNavIndex(markdown: string, indexPath: string): NavSection[] {
  const root: NavSection = { key: "", title: "", level: 0, items: [], children: [] };
  const stack: NavSection[] = [root];

  for (const line of stripNoise(markdown).split("\n")) {
    const h = HEADING_RE.exec(line);
    if (h) {
      const level = h[1].length;
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      const parent = stack[stack.length - 1];
      const title = cleanTitle(h[2]);
      const section: NavSection = {
        key: parent.key ? `${parent.key}/${title}` : title,
        title,
        level,
        items: [],
        children: [],
      };
      parent.children.push(section);
      stack.push(section);
      continue;
    }

    const current = stack[stack.length - 1];
    for (const m of line.matchAll(LINK_RE)) {
      if (m[1] === "!") continue;
      const path = resolveLink(indexPath, m[3]);
      if (!path) continue;
      current.items.push({ label: cleanTitle(m[2]), path });
    }
  }

  return prune(root.children);
}

/** Return the keys of every section (and its ancestors) containing `path`. */
export function sectionKeysContaining(sections: NavSection[], path: string): string[] {
  const keys: string[] = [];
  const walk = (s: NavSection): boolean => {
    let hit = s.items.some((i) => i.path === path);
    for (const c of s.children) if (walk(c)) hit = true;
    if (hit) keys.push(s.key);
    return hit;
  };
  sections.forEach(walk);
  return keys;
}

/**
 * Filter sections by a case-insensitive query against item labels and paths.
 * Sections whose title matches keep all their items.
 */
export function filterNav(sections: NavSection[], query: string): NavSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  const out: NavSection[] = [];
  for (const s of sections) {
    const titleHit = s.title.toLowerCase().includes(q);
    const items = titleHit
      ? s.items
      : s.items.filter(
          (i) => i.label.toLowerCase().includes(q) || i.path.toLowerCase().includes(q),
        );
    const children = filterNav(s.children, q);
    if (items.length > 0 || children.length > 0) out.push({ ...s, items, children });
  }
  return out;
}

/** Count all items in a section, including sub-sections. */
export function countItems(section: NavSection): number {
  return section.items.length + section.children.reduce((n, c) => n + countItems(c), 0);
}
