## Recursive search

You already have a complete grep for individual files. With `-r`, `mygrep`
walks whole directories, like `grep -r TODO src`. The challenge is not walking,
but doing it **deterministically**: the output order must always be the same.

### Mental model: depth first, sorted names

GNU grep walks directories in the order the system returns them
([readdir](https://man7.org/linux/man-pages/man3/readdir.3.html "Reads directory entries in an order that depends on the file system")),
which depends on the file system. That is why scripts use
`grep -rl x . | sort`. `mygrep` fixes a rule: in each directory, entries are
sorted by their **bytes** (like `ls` under `LC_ALL=C`: uppercase before
lowercase) and processed in that order; a subdirectory is walked completely
**at the moment it appears**, before moving to the next entry.

```mermaid
---
title: Visit order of mygrep -rl x t
---
flowchart TD
  t["t/"] --> B["1. t/B.txt"]
  t --> a["t/a/"]
  a --> z["2. t/a/z.txt"]
  t --> ac["3. t/a-c.txt"]
  t --> b["4. t/b.txt"]
```

Note that `t/a/z.txt` comes before `t/a-c.txt`: what is compared is the **entry
name** (`a` against `a-c.txt`, and the shorter one wins as a prefix), not the
full path. If you sorted full paths, `-` (byte 45) would come before `/`
(byte 47) and the order would change.

### This stage's contract

- **`-r` with a directory operand:** searches every regular file inside it, at
  any depth, in the order described. Hidden entries (starting with `.`) are
  included.
- **`-r` with a file operand:** searched as usual.
- **`-r` without operands:** walks the current directory. Names have no `./`:
  `sub/dos.txt`, not `./sub/dos.txt`. With the explicit operand `.`, they do:
  `./uno.txt`.
- **Names:** the operand, `/` and the relative path inside it. If the operand
  already ends with `/` (`docs/`), no extra one is added: `docs/a.txt`.
- **Prefix:** files found inside a directory always carry `NAME:` (unless
  `-h`). A single file operand with `-r` has no prefix; with two or more
  operands, as always, it does.
- **Modes:** `-c` prints one line per walked file, zeros included; `-l` lists
  those with matches; `-n`, `-h`, `-i` and the rest work as before.
- **Errors:** a missing operand gives
  `mygrep: NAME: No such file or directory`, processing continues with the
  others and the final status is 2. An unreadable subdirectory is reported the
  same way and the walk continues (not tested).
- **Symbolic links and special files** met during the walk are skipped (not
  followed). Not tested.
- **Without `-r`,** a directory is still the `Is a directory` error.
- A tree without files selects nothing: status 1.

### Examples

```sh
mkdir -p src/net
printf 'package main\n// TODO: flags\n' > src/main.go
printf '// TODO: timeouts\n' > src/net/http.go
printf 'nada\n' > src/util.go
mygrep -r TODO src
```

```text
src/main.go:// TODO: flags
src/net/http.go:// TODO: timeouts
```

```sh
mkdir -p d/sub
printf 'foo\nfoo\n' > d/a.txt
printf 'bar\n' > d/b.txt
printf 'Foo\n' > d/sub/c.txt
mygrep -rc foo d
mygrep -ril foo d
```

```text
d/a.txt:2
d/b.txt:0
d/sub/c.txt:0
d/a.txt
d/sub/c.txt
```

The output of `-r` chains with other tools:

```sh
mkdir -p repo/lib repo/bin
printf 'x\n' > repo/lib/a.c
printf 'x\n' > repo/bin/b.c
mygrep -rl x . | sort
```

```text
./repo/bin/b.c
./repo/lib/a.c
```

### How to implement it

1. Write a recursive function that receives the path to open and the name to
   show. List the directory
   ([reading a directory](ref:read-dir "Returns the entries of a directory")),
   sort the names by bytes and, for each entry: directory, recurse; regular
   file, search; anything else, nothing.
2. Use the entry type **without following links** (`lstat` or the type that
   comes with the directory listing).
3. Watch out for each language's shortcuts: Go's `os.ReadDir` already returns
   names sorted by bytes; Python's `os.walk` lists a directory's files before
   entering its subdirectories, which gives a different order; in Zig,
   `Dir.iterate` returns the system order and you must sort with
   `std.mem.lessThan`.
4. Compute the displayed name with the `/` rule and the special "no operands"
   case.

### Try it locally

```sh
cat > s10.sh <<'EOF'
mkdir -p t/a
printf 'x\n' > t/a/z.txt
printf 'x\n' > t/a-c.txt
printf 'x\n' > t/B.txt
printf 'x\n' > t/b.txt
mygrep -rl x t
EOF
sh harness/run.sh < s10.sh
```

Expected: `t/B.txt`, `t/a/z.txt`, `t/a-c.txt`, `t/b.txt`.

### When a test fails

- **`t/a-c.txt` comes before `t/a/z.txt`:** you sorted full paths; sort names
  within each directory and enter the subdirectory when you reach it.
- **`t/b.txt` comes before `t/B.txt`:** you used a case-insensitive or
  locale-dependent order; compare bytes.
- **`.env` or `.config` are missing:** do not filter hidden entries.
- **`./` appears without operands** or **`docs//a.txt`:** check the naming rule.
- **`-rc` does not print zeros:** every walked file gets its line.

### Acceptance criteria

- `recursive-search-names-files`: `-r` walks a directory and prefixes the path.
- `depth-first-byte-order`: depth first with names sorted by bytes.
- `no-operand-searches-current-directory`: `-r` without arguments walks `.`
  without `./`.
- `dot-operand-keeps-prefix`: `-r .` keeps the `./` prefix.
- `hidden-files-are-included`: hidden files and directories are walked.
- `file-operand-with-r`: `-r` on a single file does not prefix the name.
- `trailing-slash-operand`: an argument ending in `/` does not double the slash.
- `recursive-count-and-list`: `-rc` counts every file (zeros too) and `-ril`
  lists matches.
- `combined-flags-ric`: the group `-ric` works.
- `recursive-no-filename-and-numbers`: `-rh` hides paths and `-rn` adds numbers.
- `missing-operand-with-r`: a missing argument is reported and the walk
  continues.
- `empty-directory`: a tree without files exits 1.
- `pipeline-with-sort`: the output of `-r` chains with `sort` and another
  `mygrep`.
