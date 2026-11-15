## Tree format

Blobs store bytes, but not names or permissions. That is the job of the **tree**: an object that lists a directory, one entry per file or subdirectory, each pointing to another object by id. In this stage you encode trees with [`mktree`](https://git-scm.com/docs/git-mktree "Builds a tree object from ls-tree formatted text"), which reads a textual listing and writes the binary tree object. The next stage does the reverse, and the one after that builds trees from your working directory.

### The binary format

A tree's content is a sequence of entries with no separators between them:

```text
<mode> SP <name> NUL <20 raw bytes of the id>
```

- `<mode>` is ASCII octal: `100644` (regular file), `100755` (executable file) or `40000` (directory, **without** a leading zero).
- `<name>` is the entry name: one path component, never containing `/`.
- The id is stored as **20 raw bytes**, not 40 hex characters.

For one file `README.md` whose blob id is `0805455a24b6…`, the tree content is 37 bytes:

```text
31 30 30 36 34 34 20 52 45 41 44 4d 45 2e 6d 64 00 08 05 45 5a 24 b6 …
 1  0  0  6  4  4 SP  R  E  A  D  M  E  .  m  d NUL ─── 20-byte id ───
```

6 (mode) + 1 (space) + 9 (name) + 1 (NUL) + 20 (id) = 37. Then the usual envelope applies: `tree 37\0` + content, SHA-1 for the id, zlib for the file.

### Git's sort order

Entries are sorted by name **as bytes**, but a directory sorts as if its name ended in `/`. That small rule decides the id, so it matters:

| Name      | Type | Sort key  |
| --------- | ---- | --------- |
| `foo-bar` | blob | `foo-bar` |
| `foo.txt` | blob | `foo.txt` |
| `foo`     | tree | `foo/`    |
| `foo0`    | blob | `foo0`    |

Because `-` (0x2d) < `.` (0x2e) < `/` (0x2f) < `0` (0x30), the directory `foo` goes **after** `foo.txt` and **before** `foo0`. Sorting plain names would put `foo` first and give a different tree id. Compare bytes, never locale-aware strings.

### The contract: `mygit mktree`

`mktree` reads its listing from **stdin**; each non-empty line has exactly the format `ls-tree` will print in the next stage:

```text
<mode> SP <type> SP <40-hex id> TAB <name>
```

- Accepted pairs: `100644 blob`, `100755 blob`, `040000 tree`. In the input a directory mode has six digits (`040000`); in the object it is stored as `40000`.
- Every id must name an object that exists in `.git/objects` and has the declared type.
- The input can come in any order: you sort it.
- It writes the tree object and prints its id and `\n`. Empty input produces the empty tree, `4b825dc642cb6eb9a060e54bf8d69288fbee4904`, which is also written.
- Errors (exit code 1, no tree written): a line without the TAB before the name, an unknown mode or a mode/type mismatch, an object that does not exist, or an object of another type (for example a blob declared as `tree`).

### Example

```sh
mygit init
printf '# Demo\n' > README.md
b=$(mygit hash-object -w README.md)
t=$(printf '100644 blob %s\tREADME.md\n' "$b" | mygit mktree)
echo "$t"
mygit cat-file -t "$t"
mygit cat-file -s "$t"
find .git/objects -type f | sort
```

```text
Initialized empty Git repository in .git/
707f7fae1d084d56c9c820626932ff24b51265a2
tree
37
.git/objects/08/05455a24b6c68fbc38d0fa5d121f735984285d
.git/objects/70/7f7fae1d084d56c9c820626932ff24b51265a2
```

If `-s` prints 57, you stored the id as 40 hex characters instead of 20 bytes.

### Implementation direction

- Read all of [stdin](ref:read-stdin "Reads standard input until end of file") as bytes; split into lines; skip empty ones.
- Split each line at the TAB first (the name may contain spaces), then split the left part at single spaces into mode, type and id.
- Convert the id from hex to bytes with [hex decoding](ref:hex "Turns hexadecimal text into bytes").
- Sort by a key that appends `/` to directory names, comparing [bytes](ref:sort-bytes "Sorts using a custom key or comparison").
- Reuse the object writer from `hash-object -w` with type `tree`.

### Test locally

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'x\n' > x.txt
x=$(mygit hash-object -w x.txt)
printf '100644 blob %s\tb.txt\n100644 blob %s\ta.txt\n' "$x" "$x" | mygit mktree
EOF
```

With Git installed, feed the same lines to `git mktree` in a scratch repository and compare ids.

### Debugging

- **Correct size, wrong id**: entry order. Check the `foo` / `foo.txt` / `foo0` case.
- **Size 20 bytes larger per entry**: hex id stored as text.
- **Directory entries break the id**: you wrote `040000` into the object; store `40000`.
- **`printf … | mygit mktree` hangs locally**: you are reading stdin with a function that waits for more input; read to end of file.

### Acceptance criteria

- ✅ A one-entry tree gets Git's id, type `tree` and size 37 bytes (20 raw id bytes).
- ✅ Empty input writes the empty tree `4b825dc…`.
- ✅ Any input order yields the same tree id.
- ✅ A subtree sorts as if its name ended in `/`: `foo-bar`, `foo.txt`, `foo`, `foo0`.
- ✅ The same blob as `100644` and as `100755` gives two different trees.
- ✅ An entry whose object does not exist fails with exit code 1.
- ✅ An entry whose type does not match its object fails with exit code 1.
- ✅ A line without the TAB before the name fails with exit code 1.
