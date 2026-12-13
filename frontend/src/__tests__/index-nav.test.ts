import { describe, it, expect } from "vitest";
import {
  countItems,
  filterNav,
  normalizePath,
  parseNavIndex,
  resolveLink,
  sectionKeysContaining,
} from "../lib/index-nav";

const INDEX = `---
title: x
---
# Shelf index

> See [people map](../people-map.md) and [history](../history-index.md).

## people/

[alice](people/alice.md), [ボブ（bob）](people/bob.md), [ext](https://example.com)

## ai/

[crab](ai/crab.md), <!-- [gone](ai/gone.md) -->[owl](ai/owl.md)

### ai/letters/ — letters between AIs

- [2026-01-01-from-x](ai/letters/2026-01-01-from-x.md)（note）

## empty

Nothing here.

\`\`\`
[not a link](code/fake.md)
\`\`\`
`;

describe("normalizePath", () => {
  it("resolves dot segments", () => {
    expect(normalizePath("a/b/../c/./d.md")).toBe("a/c/d.md");
    expect(normalizePath("a/../../b.md")).toBe("b.md");
  });
});

describe("resolveLink", () => {
  it("resolves relative to the index directory", () => {
    expect(resolveLink("memory/wiki/INDEX.md", "people/a.md")).toBe("memory/wiki/people/a.md");
    expect(resolveLink("memory/wiki/INDEX.md", "../map.md")).toBe("memory/map.md");
  });

  it("ignores external links and anchors", () => {
    expect(resolveLink("INDEX.md", "https://example.com")).toBeNull();
    expect(resolveLink("INDEX.md", "mailto:a@b")).toBeNull();
    expect(resolveLink("INDEX.md", "#top")).toBeNull();
  });

  it("strips fragments and decodes percent-encoding", () => {
    expect(resolveLink("w/INDEX.md", "p/%E3%81%82.md#x")).toBe("w/p/あ.md");
  });
});

describe("parseNavIndex", () => {
  const tree = parseNavIndex(INDEX, "memory/wiki/INDEX.md");

  it("uses the h1 as the single root", () => {
    expect(tree).toHaveLength(1);
    expect(tree[0].title).toBe("Shelf index");
    expect(tree[0].items.map((i) => i.path)).toEqual([
      "memory/people-map.md",
      "memory/history-index.md",
    ]);
  });

  it("builds categories from headings, dropping empty ones", () => {
    expect(tree[0].children.map((c) => c.title)).toEqual(["people", "ai"]);
  });

  it("collects relative links only, with labels", () => {
    expect(tree[0].children[0].items).toEqual([
      { label: "alice", path: "memory/wiki/people/alice.md" },
      { label: "ボブ（bob）", path: "memory/wiki/people/bob.md" },
    ]);
  });

  it("skips links inside HTML comments and code fences", () => {
    const ai = tree[0].children[1];
    expect(ai.items.map((i) => i.label)).toEqual(["crab", "owl"]);
  });

  it("nests deeper headings and strips trailing slashes from titles", () => {
    const ai = tree[0].children[1];
    expect(ai.children).toHaveLength(1);
    expect(ai.children[0].title).toBe("ai/letters — letters between AIs");
    expect(ai.children[0].key).toBe("Shelf index/ai/ai/letters — letters between AIs");
    expect(countItems(ai)).toBe(3);
  });
});

describe("sectionKeysContaining", () => {
  it("returns the section chain containing the path", () => {
    const tree = parseNavIndex(INDEX, "INDEX.md");
    expect(sectionKeysContaining(tree, "ai/letters/2026-01-01-from-x.md").sort()).toEqual(
      ["Shelf index", "Shelf index/ai", "Shelf index/ai/ai/letters — letters between AIs"].sort(),
    );
    expect(sectionKeysContaining(tree, "nope.md")).toEqual([]);
  });
});

describe("filterNav", () => {
  const tree = parseNavIndex(INDEX, "INDEX.md");

  it("returns the tree untouched for an empty query", () => {
    expect(filterNav(tree, "  ")).toBe(tree);
  });

  it("keeps only matching items and their ancestors", () => {
    const res = filterNav(tree, "BOB");
    expect(res[0].items).toEqual([]);
    expect(res[0].children).toHaveLength(1);
    expect(res[0].children[0].items.map((i) => i.label)).toEqual(["ボブ（bob）"]);
  });

  it("keeps every item of a section whose title matches", () => {
    const res = filterNav(tree, "people");
    const people = res[0].children.find((c) => c.title === "people");
    expect(people?.items).toHaveLength(2);
  });
});
