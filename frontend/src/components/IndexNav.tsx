import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { NavIndex } from "../hooks/useNavIndex";
import { countItems, filterNav, sectionKeysContaining } from "../lib/index-nav";
import type { NavSection } from "../lib/index-nav";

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
    for (const k of sectionKeysContaining(index.sections, currentPath)) s.add(k);
    return s;
  });

  // Expand the categories that contain the current file whenever it changes.
  const [prevPath, setPrevPath] = useState(currentPath);
  if (prevPath !== currentPath) {
    setPrevPath(currentPath);
    const keys = sectionKeysContaining(index.sections, currentPath);
    if (keys.some((k) => !open.has(k))) setOpen(new Set([...open, ...keys]));
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(owner, repo), JSON.stringify([...open]));
    } catch {
      // storage unavailable
    }
  }, [open, owner, repo]);

  const activeRef = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [currentPath]);

  const filtering = query.trim() !== "";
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
        <Link
          to={`/${owner}/${repo}/blob/${index.path}`}
          onClick={onNavigate}
          className={`mb-2 block truncate text-sm font-bold ${
            currentPath === index.path ? "text-[#0969da]" : "text-[#1f2328] hover:text-[#0969da]"
          }`}
        >
          {rootTitle}
        </Link>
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
        {topItems.length > 0 && <div className="mb-1">{renderItems(topItems, -1)}</div>}
        <ul>{topSections.map((s) => renderSection(s, 0))}</ul>
        {filtering && sections.length === 0 && (
          <p className="px-2 py-4 text-[13px] text-[#59636e]">該当なし</p>
        )}
      </div>
    </nav>
  );
}
