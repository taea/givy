/**
 * Directory-based "rooms" shown in the sidebar below the INDEX.md categories.
 *
 * Rooms are the directories next to the one holding INDEX.md (e.g. for
 * `memory/wiki/INDEX.md`, every directory in `memory/` except `wiki/`).
 * Their contents are listed lazily from the tree API.
 */

import type { TreeEntry } from "../api/client";

/** A directory listing split into sub-directories and markdown files. */
export interface RoomListing {
  dirs: { name: string; path: string }[];
  files: { name: string; label: string; path: string }[];
}

/** Japanese names for the rooms of the nagaya memory. */
export const ROOM_LABELS: Record<string, string> = {
  sujigaki: "筋書き",
  engawa: "縁側",
  kara: "殻",
  asakan: "朝刊",
  nikki: "日記",
  yota: "与太話",
  bokete: "bokete",
  keijiban: "掲示板",
  fumibako: "文箱",
  namalog: "生ログ",
  "x-distill": "X 蒸留",
  mokuroku: "目録",
  kura: "蔵",
};

/** Preferred order of rooms; unknown rooms follow alphabetically. */
export const ROOM_ORDER = [
  "sujigaki",
  "engawa",
  "kara",
  "asakan",
  "nikki",
  "yota",
  "bokete",
  "keijiban",
  "fumibako",
  "namalog",
  "x-distill",
  "mokuroku",
  "kura",
];

/** Display label for a room directory name. */
export function roomLabel(name: string): string {
  const ja = ROOM_LABELS[name];
  return ja && ja !== name ? `${ja}（${name}）` : name;
}

/** Directory containing the given file path ("" for top-level files). */
export function dirname(path: string): string {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
}

function join(dir: string, name: string): string {
  return dir ? `${dir}/${name}` : name;
}

function isMarkdown(name: string): boolean {
  return /\.(md|mdx|html)$/i.test(name);
}

/**
 * Split a directory listing into sub-directories (A→Z) and markdown files
 * (newest first: date-prefixed names sort descending).
 */
export function toListing(dir: string, entries: TreeEntry[]): RoomListing {
  const dirs = entries
    .filter((e) => e.type === "tree" && !e.name.startsWith("."))
    .map((e) => ({ name: e.name, path: join(dir, e.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const files = entries
    .filter((e) => e.type === "blob" && isMarkdown(e.name))
    .map((e) => ({
      name: e.name,
      label: e.name.replace(/\.(md|mdx)$/i, ""),
      path: join(dir, e.name),
    }))
    .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
  return { dirs, files };
}

/**
 * Pick the room directories from the listing of the base directory,
 * excluding the directory that holds the index, in ROOM_ORDER.
 */
export function pickRooms(base: string, entries: TreeEntry[], exclude: string): RoomListing {
  const listing = toListing(base, entries);
  const rank = (name: string) => {
    const i = ROOM_ORDER.indexOf(name);
    return i === -1 ? ROOM_ORDER.length : i;
  };
  listing.dirs = listing.dirs
    .filter((d) => d.path !== exclude)
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  listing.files.sort((a, b) => a.name.localeCompare(b.name));
  return listing;
}

/** Every ancestor directory of `path` that lies strictly under `base`. */
export function ancestorDirs(base: string, path: string): string[] {
  const prefix = base ? `${base}/` : "";
  if (!path.startsWith(prefix)) return [];
  const parts = path.slice(prefix.length).split("/");
  const out: string[] = [];
  for (let i = 1; i < parts.length; i++) out.push(prefix + parts.slice(0, i).join("/"));
  return out;
}
