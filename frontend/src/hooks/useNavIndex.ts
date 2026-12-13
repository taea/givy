import { useEffect, useState } from "react";
import { getBlob } from "../api/client";
import { NAV_INDEX_CANDIDATES, parseNavIndex } from "../lib/index-nav";
import type { NavSection } from "../lib/index-nav";

/** Parsed navigation index for a repository. */
export interface NavIndex {
  path: string;
  sections: NavSection[];
}

const cache = new Map<string, Promise<NavIndex | null>>();

async function loadNavIndex(owner: string, repo: string): Promise<NavIndex | null> {
  for (const path of NAV_INDEX_CANDIDATES) {
    try {
      const blob = await getBlob(owner, repo, path);
      if (blob.isBinary) continue;
      return { path, sections: parseNavIndex(blob.content, path) };
    } catch {
      // not found: try the next candidate
    }
  }
  return null;
}

/**
 * Load the INDEX.md-based navigation for a repository, or null when the
 * repository has no index. Results are cached for the lifetime of the page.
 */
export function useNavIndex(owner?: string, repo?: string): NavIndex | null {
  const key = owner && repo ? `${owner}/${repo}` : "";
  const [state, setState] = useState<{ key: string; index: NavIndex | null }>({
    key: "",
    index: null,
  });

  useEffect(() => {
    if (!owner || !repo) return;
    let p = cache.get(key);
    if (!p) {
      p = loadNavIndex(owner, repo);
      cache.set(key, p);
    }
    let alive = true;
    p.then((index) => {
      if (alive) setState({ key, index });
    });
    return () => {
      alive = false;
    };
  }, [owner, repo, key]);

  return state.key === key ? state.index : null;
}
