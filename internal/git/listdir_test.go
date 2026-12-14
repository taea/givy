package git

import (
	"os"
	"path/filepath"
	"testing"
)

func TestListDir_SymlinkToDirectoryIsTree(t *testing.T) {
	root := t.TempDir()
	repo := filepath.Join(root, "repo")
	outside := filepath.Join(root, "outside")
	for _, d := range []string{repo, filepath.Join(outside, "sub")} {
		if err := os.MkdirAll(d, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(outside, "sub", "note.md"), []byte("# hi\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(repo, "file.md"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(repo, "linkdir")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(repo, "file.md"), filepath.Join(repo, "linkfile")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(root, "missing"), filepath.Join(repo, "broken")); err != nil {
		t.Fatal(err)
	}

	entries, err := ListDir(repo, "")
	if err != nil {
		t.Fatal(err)
	}
	types := map[string]string{}
	for _, e := range entries {
		types[e.Name] = e.Type
	}
	want := map[string]string{"file.md": "blob", "linkdir": "tree", "linkfile": "blob", "broken": "blob"}
	for name, typ := range want {
		if types[name] != typ {
			t.Errorf("%s: type = %q, want %q", name, types[name], typ)
		}
	}

	// Listing through the symlinked directory works too.
	sub, err := ListDir(repo, "linkdir/sub")
	if err != nil {
		t.Fatal(err)
	}
	if len(sub) != 1 || sub[0].Name != "note.md" || sub[0].Type != "blob" {
		t.Errorf("linkdir/sub entries = %+v", sub)
	}
}
