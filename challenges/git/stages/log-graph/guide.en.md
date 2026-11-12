## Walk history

Each commit knows its parents, so history is a graph you can walk backwards from any commit: a **directed acyclic graph** (DAG). Branches are just entry points into it. In this stage you print that walk the way [`git log`](https://git-scm.com/docs/git-log "Shows the commit history") does, starting at `HEAD` or at any name `rev-parse` understands.

### Mental model

```mermaid
---
title: log follows first parents
---
flowchart RL
  merge["7b3a8ef Merge side work"] -->|first parent| main["49f5b5a Main work"]
  merge -.->|second parent| side["47a703b Side work"]
  main --> base["bd47358 Base"]
  side --> base
```

A merge commit has two (or more) parents. Real `git log` shows every reachable commit, ordered by date, which needs a priority queue and tie-breaking rules. `mygit log` does the simpler, fully deterministic walk that `git log --first-parent` does: from the start commit, print it and move to its **first** parent, until a commit has no parents. The side branch (`Side work` above) is not printed; the merge commit still lists both parents.

### Output format

`mygit log` prints exactly what `git log --first-parent --date=raw` prints. For each commit:

```text
commit <40-hex id>
Merge: <first 7 hex of each parent, separated by spaces>     (only for merge commits)
Author: <author name> <<author email>>
Date:   <author date, as stored>

    <message line 1>
    <message line 2>
```

- `Date:` is followed by **three** spaces, and shows the **author** date as stored in the commit (`1700000300 +0000`), not the committer's.
- Every message line is indented with four spaces, including blank lines inside the message (they become four spaces). The message's final newline does not produce an extra line.
- Commits are separated by one blank line; there is no blank line after the last one.

### The contract: `mygit log [<name>]`

- Without arguments it starts at `HEAD`. On a branch without commits it fails with exit code 1 (`your current branch 'main' does not have any commits yet`).
- With `<name>` it starts at `rev-parse <name>`: a branch name, `refs/heads/…`, `HEAD` or a full commit id.
- Errors (exit code 1): an unknown name, or an object that is not a commit.

### Examples

Three commits made with `mygit commit` at increasing dates:

```text
commit c7d84d43a1664b33b5e0489f4472fea01e9ce4b8
Author: Ada Lovelace <ada@example.com>
Date:   1700000200 +0000

    Third

commit d52ad75ecbe06f96dc80b4dfd586f674dd135f9c
Author: Ada Lovelace <ada@example.com>
Date:   1700000100 +0000

    Second

commit 20a714e8b1939bd75d5019f2055abd46aa199fb3
Author: Ada Lovelace <ada@example.com>
Date:   1700000000 +0000

    First
```

The merge from the diagram (made with `commit-tree -p "$main" -p "$side"` and `update-ref`):

```text
commit 7b3a8ef4b91b3d18a3b82aca2f5f0e7e31643620
Merge: 49f5b5a 47a703b
Author: Ada Lovelace <ada@example.com>
Date:   1700000300 +0000

    Merge side work

commit 49f5b5a78211383655cd676e9bb164a036d1984a
Author: Ada Lovelace <ada@example.com>
Date:   1700000100 +0000

    Main work

commit bd47358083de2feb6c25e38c088d7d8f5c3db918
Author: Ada Lovelace <ada@example.com>
Date:   1700000000 +0000

    Base
```

One test embeds three commits written by real Git, with different authors, time zones and a message body, and expects your log to match Git's.

### Why raw dates

Git normally shows dates like `Tue Nov 14 22:13:20 2023 +0000`. Producing that needs calendar arithmetic and time-zone handling that differ across languages and have nothing to do with Git's data model, so this project uses Git's `--date=raw` form: the timestamp exactly as stored in the commit.

### Implementation direction

- Parse the commit headers into the tree, the list of parents and the author line; the message is everything after the first blank line.
- Split the author line at its **last** `>`: before it is `name <email>`, after it is the date.
- Use a loop, not recursion: histories can be long.

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'one\n' > file.txt
mygit commit -m 'First' > /dev/null
printf 'two\n' > file.txt
mygit commit -m 'Add greeting

Explain why the greeting matters.' > /dev/null
mygit log
EOF
```

With Git installed, compare with `git log --first-parent --date=raw` on the same repository.

### Debugging

- **`Date:  ` with two spaces**: Git aligns it with `Author:`; use three.
- **Committer shown**: `Author:` and `Date:` both come from the `author` line.
- **Empty message line printed without spaces**: indent every line, even blank ones.
- **Side-branch commits appear**: follow only the first parent.
- **Trailing blank line at the end**: print the separator before each entry except the first.

### Acceptance criteria

- ✅ `log` prints `commit`, `Author` and `Date` lines, a blank line and the indented message.
- ✅ `log` walks parents from `HEAD` to the root, newest first, with a blank line between entries.
- ✅ `log <name>` starts from that branch or commit id instead of `HEAD`.
- ✅ `Author` and `Date` show the author identity and author date, not the committer's.
- ✅ A merge commit shows a `Merge:` line with 7-hex parents and `log` follows only the first parent.
- ✅ Every message line, including the blank one, is indented with four spaces.
- ✅ `log` reads a three-commit history written by real Git.
- ✅ `log` on a branch without commits fails with exit code 1.
