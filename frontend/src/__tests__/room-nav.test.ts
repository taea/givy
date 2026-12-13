import { describe, it, expect } from "vitest";
import { ancestorDirs, dirname, pickRooms, roomLabel, toListing } from "../lib/room-nav";
import type { TreeEntry } from "../api/client";

const e = (name: string, type: "blob" | "tree"): TreeEntry => ({ name, type, mode: "", size: 0 });

describe("roomLabel", () => {
  it("adds the Japanese name for known rooms", () => {
    expect(roomLabel("sujigaki")).toBe("筋書き（sujigaki）");
    expect(roomLabel("bokete")).toBe("bokete");
    expect(roomLabel("other")).toBe("other");
  });
});

describe("dirname", () => {
  it("returns the parent directory", () => {
    expect(dirname("memory/wiki/INDEX.md")).toBe("memory/wiki");
    expect(dirname("INDEX.md")).toBe("");
  });
});

describe("toListing", () => {
  it("lists dirs A→Z and markdown files newest first", () => {
    const l = toListing("memory/sujigaki", [
      e("2026-07-01-a.md", "blob"),
      e("yoriai", "tree"),
      e("2026-12-14-b.md", "blob"),
      e("nagaya", "tree"),
      e(".hidden", "tree"),
      e("image.png", "blob"),
    ]);
    expect(l.dirs.map((d) => d.path)).toEqual(["memory/sujigaki/nagaya", "memory/sujigaki/yoriai"]);
    expect(l.files).toEqual([
      { name: "2026-12-14-b.md", label: "2026-12-14-b", path: "memory/sujigaki/2026-12-14-b.md" },
      { name: "2026-07-01-a.md", label: "2026-07-01-a", path: "memory/sujigaki/2026-07-01-a.md" },
    ]);
  });
});

describe("pickRooms", () => {
  it("excludes the index directory and follows the preferred order", () => {
    const l = pickRooms(
      "memory",
      [e("kura", "tree"), e("wiki", "tree"), e("zzz", "tree"), e("engawa", "tree"), e("sujigaki", "tree"), e("MEMORY.md", "blob")],
      "memory/wiki",
    );
    expect(l.dirs.map((d) => d.name)).toEqual(["sujigaki", "engawa", "kura", "zzz"]);
    expect(l.files.map((f) => f.path)).toEqual(["memory/MEMORY.md"]);
  });
});

describe("ancestorDirs", () => {
  it("lists directories between base and the file", () => {
    expect(ancestorDirs("memory", "memory/sujigaki/nagaya/x.md")).toEqual([
      "memory/sujigaki",
      "memory/sujigaki/nagaya",
    ]);
    expect(ancestorDirs("memory", "memory/MEMORY.md")).toEqual([]);
    expect(ancestorDirs("memory", "other/x.md")).toEqual([]);
  });
});
