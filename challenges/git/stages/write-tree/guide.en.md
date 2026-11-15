## Write the working tree

You can store blobs (`hash-object -w`), encode trees (`mktree`) and read them back (`ls-tree`). Put them together: [`write-tree`](https://git-scm.com/docs/git-write-tree "Creates a tree object from the current index") takes a **snapshot** of the whole working directory, writing a blob for every file and a tree for every directory, and prints the id of the root tree. That id names the exact state of every file, so two identical directories always get the same id.

### Mental model

```mermaid
---
title: write-tree works bottom-up
---
flowchart BT
  util["src/lib/util.c → blob"] --> lib["src/lib → tree"]
  main["src/main.c → blob"] --> src["src → tree"]
  lib --> src
  readme["README.md → blob"] --> root["root tree → printed id"]
  src --> root
```

A directory's tree can only be written once you know the ids of everything inside it, so the walk is recursive: children first, then the directory. Each level is exactly what `mktree` already encodes: entries with mode, name and id, sorted in Git's order.

### No staging area: an explicit simplification

Real `git write-tree` does not read the working directory. It writes the tree of the **index** (the staging area that `git add` fills). This project has no index, so `mygit write-tree` behaves like `git add -A` followed by `git write-tree`: it snapshots everything in the working directory. The resulting objects and ids are the same ones Git would produce for those files.

### The contract: `mygit write-tree`

- Takes no arguments and requires `./.git`.
- Walks the current directory recursively and skips the entry named `.git` in the root.
- A regular file becomes a blob. Its mode is `100755` if the owner execute permission is set, otherwise `100644`.
- A directory becomes a subtree (mode `40000`). A directory with no files inside (even through nested empty directories) produces **no entry**, as in Git, which does not track empty directories.
- Hidden files such as `.env` are included: there is no `.gitignore` support.
- Only regular files and directories are supported; symbolic links and other file types are outside this project.
- Writes every blob and tree, and prints the root tree id and `\n`. An empty working directory gives the empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`.
- Outside a repository it fails with exit code 1.

### Examples

```sh
mygit init
printf '# App\n' > README.md
mkdir -p src/lib
printf 'int main;\n' > src/main.c
printf 'int util;\n' > src/lib/util.c
t=$(mygit write-tree)
echo "$t"
mygit ls-tree "$t"
mygit ls-tree -r "$t"
```

```text
Initialized empty Git repository in .git/
7fd50af2a3e8d93c165573d70671a9ed41492e41
100644 blob 95f541a31a59581a0805203467c33f6baf1df983	README.md
040000 tree 8c627bfdc11ed629a83d23edd80d0f2bed3893b2	src
100644 blob 95f541a31a59581a0805203467c33f6baf1df983	README.md
100644 blob 79f98fba4fb8b030c1b5001511229e38a70eb931	src/lib/util.c
100644 blob f7fb5910a6050ac2cd2cc4563a8651c523a2c526	src/main.c
```

The sort rule from `mktree` applies at every level. With a directory `foo` next to `foo.txt`, `foo-bar` and `foo0`:

```text
100644 blob 00750edc07d6415dcc07ae0351e9397b0222b7ba	foo-bar
100644 blob 0cfbf08886fca9a91cb753ec8734c84fcbe52c9f	foo.txt
040000 tree 345e8d6df14750e35468d65f7c5914663841352b	foo
100644 blob b8626c4cff2849624fb67f87cd0ad72b163671ad	foo0
```

### Content addressing in action

- Two files with identical content (`a.txt` and `copy/a.txt`) share **one** blob object.
- Running `write-tree` twice without changes gives the same id and writes nothing new.
- After editing a file the root id changes, and the old tree is still in the store: objects are never modified or deleted.

### Implementation direction

- [List a directory](ref:read-dir "Lists the entries of a directory") and treat each entry by type; the listing order does not matter because you sort the entries.
- Read the [permission bits](ref:file-mode "File metadata with the Unix permission bits") of each file: owner execute is `0o100`.
- Return "no entry" for a directory whose tree would be empty, and let the caller skip it; only the root tree is always written.
- Reuse your tree encoder from `mktree` and your object writer.

### Test locally

```sh
sh harness/run.sh <<'EOF'
mygit init
mkdir -p src empty
printf 'x\n' > src/x.txt
printf '#!/bin/sh\n' > run.sh
chmod +x run.sh
t=$(mygit write-tree)
mygit ls-tree -r "$t"
EOF
```

With Git installed, run `git add -A && git write-tree` on a copy of the same directory and compare the ids.

### Debugging

- **Root id differs but subtrees match**: sort order at the root (directories sort as `name/`).
- **Extra entry**: `.git` was included, or an empty directory produced an empty tree entry.
- **`100644` for an executable**: you checked the wrong permission bit or the file's group/other bits.
- **Different id on each run**: you included timestamps or listing order somewhere.

### Acceptance criteria

- ✅ `write-tree` stores the blob and the root tree and prints the tree id.
- ✅ Nested directories become subtrees, with the same ids as Git.
- ✅ Directories sort as `name/` among files (`foo-bar`, `foo.txt`, `foo`, `foo0`).
- ✅ Files with the owner execute bit get `100755`; the rest `100644`.
- ✅ Hidden files are included; the `.git` directory never is.
- ✅ Empty directories, even nested ones, produce no entry.
- ✅ An empty working directory gives the empty tree `4b825dc…`.
- ✅ Two files with identical content share one blob object.
- ✅ The same files give the same id; after an edit the id changes and old objects stay.
- ✅ `write-tree` works inside a repository and fails with exit code 1 in a directory without `.git`.
