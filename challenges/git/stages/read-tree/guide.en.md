## Read trees

You can encode a tree with `mktree`. Now decode one: walk the binary entries and print them the way [`git ls-tree`](https://git-scm.com/docs/git-ls-tree "Lists the contents of a tree object") does. The same listing becomes the `-p` output of `cat-file` for trees, and `-r` gives you the full list of files in a snapshot, which `restore` and `checkout` will need later.

### Parsing entries

A tree's content is `<mode> SP <name> NUL <20 bytes>` repeated until the end. Parse it **by position**:

1. read up to the next space: the mode;
2. read up to the next NUL: the name;
3. take **exactly 20 bytes**: the raw id;
4. continue right after those 20 bytes.

The 20 id bytes are arbitrary binary data: they can contain `0x00`, `0x20` (space) or `0x0a` (newline). Splitting the whole content on NUL or on newlines breaks as soon as an id contains one of those bytes. A test uses a tree written by real Git whose three ids contain exactly those bytes.

### The contract: `mygit ls-tree [-r] [--name-only] <tree-id>`

- Options go before the id, in any order. `<tree-id>` is a full 40-hex id.
- One line per entry, **in the order stored in the tree**:

```text
<mode, 6 digits> SP <type> SP <40-hex id> TAB <name>
```

- The mode is printed with six digits: a directory stored as `40000` prints as `040000`. The type is `tree` for `040000` and `blob` for `100644` and `100755`.
- `-r` descends into subtrees: it prints only blobs, with full paths joined by `/` (`src/lib/util.c`), in tree order.
- `--name-only` prints just the name (the full path with `-r`).
- Names are printed as stored, with no quoting (a name may contain spaces).
- `mygit cat-file -p <tree-id>` prints exactly the same as `mygit ls-tree <tree-id>`; `-t` prints `tree`.
- Errors (exit code 1): the id names a blob or commit, or no object exists.

### Example

This tree was written by real Git (the test embeds it byte for byte):

```text
100644 blob dab306f45e6a154ab0fe50d67298f165cfc75392	README.md
040000 tree a0ca62515613cead1f12a93384df2ba729258ccc	bin
040000 tree 931b8536f46a5331246e1206837a24c767e98495	docs
100644 blob ccc7aa860a486752e6647d0508819c48551893b8	newline.txt
100644 blob 06f182be00bd9fb2a488897acf56f6035bd14e67	nul.txt
100644 blob 4224fc5a3061693ce54300aca0dc7046622e2012	space.txt
040000 tree dae97954e276ac6f0057ad6b88a45ada3beae35e	src
```

and `ls-tree -r` of the same tree:

```text
100644 blob dab306f45e6a154ab0fe50d67298f165cfc75392	README.md
100755 blob 848826977c9851ef3630008b1c8ed87c9594c360	bin/tool
100644 blob 8c0d02fadc02df29eefff5ad660a022b4a8e5efd	docs/guide.md
100644 blob efb0ff813f562bdad55157a0d259925e7ac2026a	docs/my notes.txt
100644 blob ccc7aa860a486752e6647d0508819c48551893b8	newline.txt
100644 blob 06f182be00bd9fb2a488897acf56f6035bd14e67	nul.txt
100644 blob 4224fc5a3061693ce54300aca0dc7046622e2012	space.txt
100644 blob 8e06f97909d4018eae59cb0ce12ea1a124554c0b	src/lib/util.c
100644 blob 78f2de106c92b0d60772bd5aa6c1e6da7bf71005	src/main.c
```

`ls-tree -r` only reads trees, never blobs, so the test only embeds the five tree objects (root, `bin`, `docs`, `src`, `src/lib`).

### Round trip with your mktree

Whatever you feed to `mktree` comes back from `ls-tree` in Git's order:

```sh
t=$(printf '100755 blob %s\trun.sh\n040000 tree %s\tlib\n100644 blob %s\tlib.txt\n' "$r" "$sub" "$x" | mygit mktree)
mygit ls-tree "$t"
```

```text
100644 blob 587be6b4c3f93f93c489c0111bba5596147a26cb	lib.txt
040000 tree 1d10dd7ad1b4eecbee5c5440d0ab907821462b81	lib
100755 blob fa11a6a9c54797a8f68963af8ffc4d92bbffc660	run.sh
```

The empty tree lists nothing and still succeeds.

### Implementation direction

- Write a function that returns the list of `(mode, name, id)` of a tree, and fails if the object type is not `tree`.
- Build the recursive listing on top of it, passing the path prefix down.
- Have `cat-file -p` call the same listing function when the type is `tree`.

### Test locally

```sh
sh harness/run.sh <<'EOF'
mygit init
printf 'x\n' > x.txt
x=$(mygit hash-object -w x.txt)
sub=$(printf '100644 blob %s\tinner.txt\n' "$x" | mygit mktree)
t=$(printf '040000 tree %s\tlib\n100644 blob %s\tlib.txt\n' "$sub" "$x" | mygit mktree)
mygit ls-tree "$t"
mygit ls-tree -r --name-only "$t"
EOF
```

### Debugging

- **Garbage or missing entries in the tree with tricky ids**: you split on NUL or newlines instead of reading 20 bytes.
- **`40000` instead of `040000`**: pad the mode to six digits when printing.
- **`-r` prints directories**: with `-r` only blobs are printed.
- **Space in `my notes.txt` breaks parsing**: the name ends at NUL, not at a space.

### Acceptance criteria

- ✅ `ls-tree` prints mode, type, id, a TAB and the name of each entry of a tree written by Git.
- ✅ `cat-file -p` on a tree prints the same listing as `ls-tree`.
- ✅ `--name-only` prints only the names, in tree order.
- ✅ `-r` descends into subtrees and prints full paths of blobs only.
- ✅ `-r --name-only` prints one full path per line.
- ✅ Entries whose raw ids contain NUL, space and newline bytes are parsed correctly.
- ✅ `ls-tree` on a tree built with your `mktree` prints the entries in Git's order.
- ✅ `ls-tree` of the empty tree prints nothing and succeeds.
- ✅ `ls-tree` on a blob id fails with exit code 1.
- ✅ `ls-tree` on an id without an object fails with exit code 1.
