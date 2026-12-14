import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { NavIndex } from "../hooks/useNavIndex";
import { getTree } from "../api/client";
import { countItems, filterNav, sectionKeysContaining } from "../lib/index-nav";
import type { NavSection } from "../lib/index-nav";
import { ancestorDirs, roomLabel, toListing } from "../lib/room-nav";
import type { RoomListing } from "../lib/room-nav";

interface IndexNavProps {
  owner: string;
  repo: string;
  index: NavIndex;
  currentPath: string;
  onNavigate?: () => void;
}

function storageKey(owner: string, repo: string) {
  return `givy:nav-open:${owner}/${repo}`;
}

function loadOpen(owner: string, repo: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey(owner, repo));
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // storage unavailable
  }
  return new Set();
}

const MAX_CRAWL_DEPTH = 12;

const listingCache = new Map<string, Promise<RoomListing>>();

function loadListing(owner: string, repo: string, dir: string): Promise<RoomListing> {
  const key = `${owner}/${repo}/${dir}`;
  let p = listingCache.get(key);
  if (!p) {
    p = getTree(owner, repo, dir).then((t) => toListing(dir, t.entries ?? []));
    p.catch(() => listingCache.delete(key));
    listingCache.set(key, p);
  }
  return p;
}

/** Runs `fn` over `items` with at most `limit` calls in flight. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function openKeysFor(index: NavIndex, path: string): string[] {
  return [
    ...sectionKeysContaining(index.sections, path),
    ...ancestorDirs(index.roomBase, path).map((d) => `dir:${d}`),
  ];
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="currentColor"
      className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
      aria-hidden
    >
      <path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

/** Sidebar navigation built from the repository's INDEX.md categories. */
export function IndexNav({ owner, repo, index, currentPath, onNavigate }: IndexNavProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => {
    const s = loadOpen(owner, repo);
    for (const k of openKeysFor(index, currentPath)) s.add(k);
    return s;
  });

  // Expand the categories that contain the current file whenever it changes.
  const [prevPath, setPrevPath] = useState(currentPath);
  if (prevPath !== currentPath) {
    setPrevPath(currentPath);
    const keys = openKeysFor(index, currentPath);
    if (keys.some((k) => !open.has(k))) setOpen(new Set([...open, ...keys]));
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(owner, repo), JSON.stringify([...open]));
    } catch {
      // storage unavailable
    }
  }, [open, owner, repo]);

  // Lazily load the listing of every open room directory.
  const [listings, setListings] = useState<Record<string, RoomListing | "error">>({});
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const key of open) {
      if (!key.startsWith("dir:")) continue;
      const dir = key.slice(4);
      if (requested.current.has(dir)) continue;
      requested.current.add(dir);
      loadListing(owner, repo, dir)
        .then((l) => setListings((prev) => ({ ...prev, [dir]: l })))
        .catch(() => {
          requested.current.delete(dir);
          setListings((prev) => ({ ...prev, [dir]: "error" }));
        });
    }
  }, [open, owner, repo]);

  const activeRef = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [currentPath]);

  const filtering = query.trim() !== "";

  // When the filter is first used, walk every room so that files in rooms
  // that were never opened can be found too. Listings are fetched level by
  // level and committed once per level to keep re-renders few.
  const [crawlDone, setCrawlDone] = useState(false);
  const crawlStarted = useRef(false);
  const roomDirs0 = index.rooms.dirs;
  useEffect(() => {
    if (!filtering || crawlStarted.current) return;
    crawlStarted.current = true;
    let alive = true;
    let finished = false;
    (async () => {
      let level = roomDirs0.map((d) => d.path);
      // Symlinked directories can form cycles, so cap how deep the walk goes.
      for (let depth = 0; level.length > 0 && depth < MAX_CRAWL_DEPTH; depth++) {
        const results = await mapLimit(level, 8, async (dir) => {
          try {
            return [dir, await loadListing(owner, repo, dir)] as const;
          } catch {
            return [dir, "error"] as const;
          }
        });
        if (!alive) return;
        const patch: Record<string, RoomListing | "error"> = {};
        const nextLevel: string[] = [];
        for (const [dir, l] of results) {
          patch[dir] = l;
          if (l !== "error") {
            requested.current.add(dir);
            nextLevel.push(...l.dirs.map((d) => d.path));
          }
        }
        setListings((prev) => ({ ...prev, ...patch }));
        level = nextLevel;
      }
      finished = true;
      setCrawlDone(true);
    })();
    return () => {
      alive = false;
      // Let a later filter resume an interrupted walk (fetched listings stay cached).
      if (!finished) crawlStarted.current = false;
    };
  }, [filtering, owner, repo, roomDirs0]);
  const crawling = filtering && !crawlDone;
  const sections = useMemo(() => filterNav(index.sections, query), [index.sections, query]);

  // A single h1 root is shown as the sidebar title rather than a category.
  const root = sections.length === 1 && sections[0].level === 1 ? sections[0] : null;
  const rootTitle = index.sections.length === 1 && index.sections[0].level === 1
    ? index.sections[0].title
    : "Index";
  const topItems = root ? root.items : [];
  const topSections = root ? root.children : sections;

  const toggle = (key: string) => {
    const next = new Set(open);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOpen(next);
  };

  const renderItems = (items: NavSection["items"], depth: number) => (
    <ul>
      {items.map((item, i) => {
        const active = item.path === currentPath;
        return (
          <li key={`${item.path}-${i}`}>
            <Link
              ref={active ? activeRef : undefined}
              to={`/${owner}/${repo}/blob/${item.path}`}
              onClick={onNavigate}
              title={item.path}
              aria-current={active ? "page" : undefined}
              className={`block truncate rounded-md py-1 pr-2 text-[13px] leading-5 ${
                active
                  ? "bg-[#ddf4ff] font-semibold text-[#0969da]"
                  : "text-[#1f2328] hover:bg-[#eaeef2]"
              }`}
              style={{ paddingLeft: `${8 + depth * 12 + 18}px` }}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  const q = query.trim().toLowerCase();
  const fileMatches = (f: { label: string; path: string }) =>
    f.label.toLowerCase().includes(q) || f.path.toLowerCase().includes(q);
  const dirMatches = (path: string, name: string): boolean => {
    if (name.toLowerCase().includes(q)) return true;
    const l = listings[path];
    if (!l || l === "error") return false;
    return l.files.some(fileMatches) || l.dirs.some((d) => dirMatches(d.path, d.name));
  };

  const renderDir = (d: { name: string; path: string }, depth: number, label: string) => {
    if (filtering && !dirMatches(d.path, d.name)) return null;
    const key = `dir:${d.path}`;
    const listing = listings[d.path];
    const loaded = listing && listing !== "error" ? listing : null;
    const isOpen = open.has(key) || (filtering && !!loaded);
    const nameHit = filtering && d.name.toLowerCase().includes(q);
    const files = loaded ? (filtering && !nameHit ? loaded.files.filter(fileMatches) : loaded.files) : [];
    return (
      <li key={key}>
        <button
          type="button"
          onClick={() => toggle(key)}
          aria-expanded={isOpen}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[13px] font-semibold leading-5 text-[#1f2328] hover:bg-[#eaeef2]"
          style={{ paddingLeft: `${8 + depth * 12}px` }}
        >
          <span className="text-[#59636e]">
            <Chevron open={isOpen} />
          </span>
          <span className="min-w-0 flex-1 truncate" title={d.path}>
            {label}
          </span>
          {loaded && (
            <span className="shrink-0 rounded-full bg-[#eaeef2] px-1.5 text-[11px] font-medium leading-4 text-[#59636e]">
              {loaded.files.length + loaded.dirs.length}
            </span>
          )}
        </button>
        {isOpen && (
          <>
            {!listing && <p className="py-1 text-[12px] text-[#59636e]" style={{ paddingLeft: `${8 + depth * 12 + 18}px` }}>読み込み中…</p>}
            {listing === "error" && <p className="py-1 text-[12px] text-red-600" style={{ paddingLeft: `${8 + depth * 12 + 18}px` }}>読み込み失敗</p>}
            {loaded && loaded.dirs.length > 0 && (
              <ul>{loaded.dirs.map((c) => renderDir(c, depth + 1, c.name))}</ul>
            )}
            {files.length > 0 && renderItems(files, depth)}
          </>
        )}
      </li>
    );
  };

  const rooms = index.rooms;
  const roomFiles = filtering ? rooms.files.filter(fileMatches) : rooms.files;
  const roomDirs = rooms.dirs.map((d) => renderDir(d, 0, roomLabel(d.name))).filter(Boolean);
  const showRooms = roomFiles.length > 0 || roomDirs.length > 0;

  const renderSection = (s: NavSection, depth: number) => {
    const isOpen = filtering || open.has(s.key);
    return (
      <li key={s.key}>
        <button
          type="button"
          onClick={() => toggle(s.key)}
          aria-expanded={isOpen}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[13px] font-semibold leading-5 text-[#1f2328] hover:bg-[#eaeef2]"
          style={{ paddingLeft: `${8 + depth * 12}px` }}
        >
          <span className="text-[#59636e]">
            <Chevron open={isOpen} />
          </span>
          <span className="min-w-0 flex-1 truncate" title={s.title}>
            {s.title}
          </span>
          <span className="shrink-0 rounded-full bg-[#eaeef2] px-1.5 text-[11px] font-medium leading-4 text-[#59636e]">
            {countItems(s)}
          </span>
        </button>
        {isOpen && (
          <>
            {s.items.length > 0 && renderItems(s.items, depth)}
            {s.children.length > 0 && (
              <ul>{s.children.map((c) => renderSection(c, depth + 1))}</ul>
            )}
          </>
        )}
      </li>
    );
  };

  return (
    <nav aria-label="Index" className="flex h-full flex-col">
      <div className="border-b border-[#d0d7de] px-3 pb-3 pt-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="絞り込み…"
          aria-label="Filter index"
          className="w-full rounded-md border border-[#d0d7de] bg-white px-2 py-1 text-[13px] outline-none focus:border-[#0969da] focus:ring-2 focus:ring-[#0969da]/20"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {(topItems.length > 0 || topSections.length > 0) && (
          <Link
            to={`/${owner}/${repo}/blob/${index.path}`}
            onClick={onNavigate}
            title={`${rootTitle}（${index.path}）`}
            className={`block px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider ${
              currentPath === index.path ? "text-[#0969da]" : "text-[#59636e] hover:text-[#0969da]"
            }`}
          >
            棚
          </Link>
        )}
        {topItems.length > 0 && <div className="mb-1">{renderItems(topItems, -1)}</div>}
        <ul>{topSections.map((s) => renderSection(s, 0))}</ul>
        {showRooms && (
          <div className={topItems.length > 0 || topSections.length > 0 ? "mt-3 border-t border-[#d0d7de] pt-3" : ""}>
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#59636e]">部屋</p>
            {roomFiles.length > 0 && renderItems(roomFiles, -1)}
            <ul>{roomDirs}</ul>
          </div>
        )}
        {crawling && (
          <p className="px-2 py-2 text-[12px] text-[#59636e]">部屋を探してる…</p>
        )}
        {filtering && !crawling && sections.length === 0 && !showRooms && (
          <p className="px-2 py-4 text-[13px] text-[#59636e]">該当なし</p>
        )}
      </div>
    </nav>
  );
}
