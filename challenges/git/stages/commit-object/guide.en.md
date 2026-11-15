## Create commits

`write-tree` gives you the id of a snapshot. A **commit** turns that snapshot into history: a small text object that names a tree, the commit(s) it comes from, who made it and when, and why. [`git commit-tree`](https://git-scm.com/docs/git-commit-tree "Creates a commit object from a tree and optional parents") creates exactly that object, nothing else: it does not move any branch (that is the next stage).

### Mental model

```mermaid
---
title: A commit points to a snapshot and to its past
---
flowchart LR
  c2["commit ce7bc02<br/>Second"] -->|tree| t2["tree a3424b7"]
  c2 -->|parent| c1["commit 82198e6<br/>First"]
  c1 -->|tree| t1["tree aaa96ce"]
  t2 --> b2["blob hello again"]
  t1 --> b1["blob hello"]
```

Because a commit contains its parents' ids, and its own id is the hash of that content, changing anything in the past changes every id after it. That is why Git history is tamper-evident.

### Commit format

The content is plain text, one header per line, a blank line, then the message:

```text
tree <tree id>
parent <parent id>          (zero or more lines, in -p order)
author <name> <<email>> <date>
committer <name> <<email>> <date>

<message>
```

The usual envelope (`commit <size>\0`, SHA-1, zlib) applies.

### Identity and time: deterministic by design

`mygit` reads identity and time **only** from six environment variables, the same ones real Git honors:

| Variable              | Example            |
| --------------------- | ------------------ |
| `GIT_AUTHOR_NAME`     | `Ada Lovelace`     |
| `GIT_AUTHOR_EMAIL`    | `ada@example.com`  |
| `GIT_AUTHOR_DATE`     | `1700000000 +0000` |
| `GIT_COMMITTER_NAME`  | `Ada Lovelace`     |
| `GIT_COMMITTER_EMAIL` | `ada@example.com`  |
| `GIT_COMMITTER_DATE`  | `1700000000 +0000` |

Dates use Git's raw format: Unix seconds, a space, and a `+HHMM` or `-HHMM` offset. Copy the value **verbatim**: no parsing, no clock, no configuration file. Real Git falls back to its config and the current time; `mygit` does not, so the same scenario always produces the same ids. If any of the six variables is not set, it is an error. The **author** wrote the change; the **committer** recorded it (they differ after a rebase or when applying someone else's patch).

Scenarios set them with `export` (read them with your language's [environment access](ref:env "Reads a process environment variable")):

```sh
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
```

### The contract: `mygit commit-tree <tree> [-p <parent>]... -m <message>`

- The tree id comes first; then `-p` and `-m`, each followed by its value, in any order.
- `<tree>` must be an existing **tree** object. Each `-p` must be an existing **commit**. Parents keep the order of the `-p` options; swapping them gives a different commit.
- Exactly one `-m`. The message is stored as given, followed by `\n` unless it already ends with one. A message may contain newlines (subject, blank line, body).
- It writes the commit object and prints its id and `\n`.
- `cat-file -p <commit>` prints the commit content exactly (you already print non-tree content verbatim); `-t` prints `commit`.
- Errors (exit code 1, no commit written): an identity variable is missing, the tree id is not a tree, a parent does not exist or is not a commit, or `-m` is missing.

### Example

```sh
mygit init
printf 'hello\n' > hello.txt
t=$(mygit write-tree)
c=$(mygit commit-tree "$t" -m 'Initial commit')
mygit cat-file -p "$c"
```

```text
Initialized empty Git repository in .git/
tree aaa96ced2d9a1c8e72c56b253a0e2fe78393feb7
author Ada Lovelace <ada@example.com> 1700000000 +0000
committer Ada Lovelace <ada@example.com> 1700000000 +0000

Initial commit
```

A second commit with `-p "$c1"`, after changing the file and the dates to `1700000100 +0000`:

```text
ce7bc02f345ab46616079b9e460ef8be22f55191
tree a3424b7ffd6239c4903761039739ac2f641d9ca0
parent 82198e678acfd96e9e07e8cda5b007f9a1f5b3e7
author Ada Lovelace <ada@example.com> 1700000100 +0000
committer Ada Lovelace <ada@example.com> 1700000100 +0000

Second
```

### Implementation direction

- Parse arguments into a tree id, a list of parents and one message before touching the store.
- Validate everything (identity, tree type, parent types) **before** writing the object.
- Build the text with explicit `\n`; reuse your object writer with type `commit`.

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'hello\n' > hello.txt
c=$(mygit commit-tree "$(mygit write-tree)" -m 'Initial commit')
echo "$c"
mygit cat-file -p "$c"
EOF
```

With Git installed and the same six variables exported, `git commit-tree` on the same tree prints the same id.

### Debugging

- **Content looks right but the id differs**: a missing or extra `\n` (end of message, blank line before it), or spaces around `<email>`.
- **Author and committer swapped**: check which variables feed which line.
- **Dates reformatted**: copy the variable as is, including the offset sign.
- **An invalid commit was written before failing**: validate first, write last.

### Acceptance criteria

- ✅ `commit-tree` prints Git's id for a root commit; its type is `commit`.
- ✅ `cat-file -p` prints the commit text: tree, author, committer, blank line, message.
- ✅ `-p` adds a `parent` line after the `tree` line.
- ✅ Several `-p` options keep their order; swapping them changes the id.
- ✅ Author and committer come from their own variables; dates are copied verbatim (`-0600`, `+0530`).
- ✅ A multi-line message is stored verbatim, with exactly one final newline.
- ✅ The commit is stored as a loose object next to its tree and blob.
- ✅ Without `GIT_AUTHOR_NAME`, `commit-tree` fails with exit code 1 and writes no commit.
- ✅ A blob id instead of a tree fails with exit code 1.
- ✅ A `-p` id without an object fails with exit code 1.
- ✅ `commit-tree` without `-m` fails with exit code 1.
