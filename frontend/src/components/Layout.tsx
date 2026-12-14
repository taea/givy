import { useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { IndexNav } from "./IndexNav";
import { useNavIndex } from "../hooks/useNavIndex";

interface LayoutProps {
  children: ReactNode;
}

const DESKTOP_QUERY = "(min-width: 1024px)";
const NAV_VISIBLE_KEY = "givy:nav-visible";

function isDesktop(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(DESKTOP_QUERY).matches;
}

function loadDesktopVisible(): boolean {
  try {
    return localStorage.getItem(NAV_VISIBLE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function Layout({ children }: LayoutProps) {
  const params = useParams();
  const { owner, repo } = params;
  const location = useLocation();
  const navIndex = useNavIndex(owner, repo);

  const blobPrefix = `/${owner}/${repo}/blob/`;
  const currentPath = location.pathname.startsWith(blobPrefix) ? params["*"] || "" : "";

  const [desktopVisible, setDesktopVisible] = useState(loadDesktopVisible);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleNav = () => {
    if (isDesktop()) {
      const next = !desktopVisible;
      setDesktopVisible(next);
      try {
        localStorage.setItem(NAV_VISIBLE_KEY, next ? "1" : "0");
      } catch {
        // storage unavailable
      }
    } else {
      setMobileOpen(!mobileOpen);
    }
  };

  const hasNav = !!(owner && repo && navIndex && navIndex.sections.length > 0);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="border-b border-gray-200 bg-gray-50">
        <div className="px-4 py-3 flex items-center gap-4">
          {hasNav && (
            <button
              type="button"
              onClick={toggleNav}
              className="-ml-1 rounded-md p-1.5 text-gray-500 hover:bg-gray-200 hover:text-gray-800 cursor-pointer"
              title="Toggle index sidebar"
              aria-label="Toggle index sidebar"
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                <path d="M1 2.75A.75.75 0 0 1 1.75 2h12.5a.75.75 0 0 1 0 1.5H1.75A.75.75 0 0 1 1 2.75Zm0 5A.75.75 0 0 1 1.75 7h12.5a.75.75 0 0 1 0 1.5H1.75A.75.75 0 0 1 1 7.75ZM1.75 12h12.5a.75.75 0 0 1 0 1.5H1.75a.75.75 0 0 1 0-1.5Z" />
              </svg>
            </button>
          )}
          <Link to="/" className="hover:opacity-80">
            <img src="/logo.svg" alt="andon" className="h-9" />
          </Link>
          {owner && repo && (
            <Link to={`/${owner}/${repo}`} className="text-base font-semibold text-gray-700 hover:text-gray-900">
              {owner} <span className="text-gray-400">/</span> {repo}
            </Link>
          )}
        </div>
      </header>
      {hasNav ? (
        <div className="flex">
          {desktopVisible && (
            <aside className="hidden lg:block w-72 shrink-0 border-r border-[#d0d7de] bg-[#f6f8fa] sticky top-0 self-start h-screen">
              <IndexNav owner={owner!} repo={repo!} index={navIndex!} currentPath={currentPath} />
            </aside>
          )}
          {mobileOpen && (
            <div className="lg:hidden fixed inset-0 z-40">
              <div className="absolute inset-0 bg-black/30" onClick={() => setMobileOpen(false)} />
              <aside className="absolute left-0 top-0 h-full w-[85vw] max-w-80 bg-[#f6f8fa] shadow-xl">
                <IndexNav
                  owner={owner!}
                  repo={repo!}
                  index={navIndex!}
                  currentPath={currentPath}
                  onNavigate={() => setMobileOpen(false)}
                />
              </aside>
            </div>
          )}
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </div>
  );
}

interface BreadcrumbItem {
  label: ReactNode;
  href?: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  size?: "sm" | "base" | "lg";
}

export function Breadcrumb({ items, size = "sm" }: BreadcrumbProps) {
  const textSize = size === "lg" ? "text-lg" : size === "base" ? "text-base" : "text-sm";
  return (
    <nav className={`flex items-center gap-1 ${textSize}`}>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span className="text-gray-400">/</span>}
          {item.href ? (
            <Link to={item.href} className="text-blue-600 hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-gray-900">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
