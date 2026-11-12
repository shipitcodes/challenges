## Refs and HEAD

You can create commits, but nobody remembers 40-character ids. A **branch** is the fix, and it is almost disappointingly simple: a text file in `.git/refs/heads/` containing a commit id. `HEAD` is one more file that says which branch you are on. In this stage you write branches with [`update-ref`](https://git-scm.com/docs/git-update-ref "Safely updates the commit a ref points to"), read and move `HEAD` with [`symbolic-ref`](https://git-scm.com/docs/git-symbolic-ref "Reads or changes which branch HEAD points to"), and turn names into ids with [`rev-parse`](https://git-scm.com/docs/git-rev-parse "Resolves revision names to object ids").

### Mental model

```mermaid
---
title: From a name to a commit
---
flowchart LR
  head[".git/HEAD<br/>ref: refs/heads/main"] --> main[".git/refs/heads/main<br/>7e14cb5…"]
  main --> commit["commit 7e14cb5"]
  detached[".git/HEAD (detached)<br/>d757574…"] --> other["commit d757574"]
```

- **Symbolic HEAD** (the usual case): `.git/HEAD` contains `ref: refs/heads/<branch>\n`. The current commit is whatever that branch file contains.
- **Unborn branch**: right after `init`, `HEAD` points to `refs/heads/main` but that file does not exist yet. There is no current commit.
- **Detached HEAD**: `.git/HEAD` contains a commit id and `\n` directly, with no branch in between.

Moving a branch never touches objects: it rewrites one 41-byte file. That is why creating a branch in Git is instantaneous.

### The contract

**`mygit update-ref <ref> <commit-id>`**

- `<ref>` must have the form `refs/heads/<name>`; `<name>` may contain `/` (`feature/login` lives in `.git/refs/heads/feature/login`, creating the directory).
- `<commit-id>` must be an existing **commit** (a branch never points to a tree or a blob).
- Writes `<commit-id>\n` into `.git/<ref>`, replacing any previous value. Prints nothing.
- Errors (exit code 1, no ref created or changed): the object does not exist, it is not a commit, or the ref name is not under `refs/heads/`.

**`mygit symbolic-ref HEAD [<ref>]`**

- Without `<ref>`: prints the ref `HEAD` points to, for example `refs/heads/main`. With a detached `HEAD` it fails with exit code 1.
- With `<ref>` (it must start with `refs/heads/`): writes `ref: <ref>\n` into `.git/HEAD`. The branch does not need to exist yet. Prints nothing.

**`mygit rev-parse <name>`** prints a 40-hex id and `\n`:

| `<name>`              | Resolves to                                                               |
| --------------------- | ------------------------------------------------------------------------- |
| a 40-hex lowercase id | the same id, as is (like Git, it does not check that it exists)           |
| `HEAD`                | the commit of the branch `HEAD` points to, or the id of a detached `HEAD` |
| `refs/heads/<name>`   | the content of `.git/refs/heads/<name>`                                   |
| `<name>`              | the content of `.git/refs/heads/<name>`                                   |

It fails with exit code 1 for an unknown name and for `HEAD` on an unborn branch.

From now on, the commands that accept a name (`log`, `checkout`) resolve it with these same rules.

### Example

```sh
mygit update-ref refs/heads/main "$c1"
mygit rev-parse HEAD
mygit rev-parse main
mygit rev-parse refs/heads/main
mygit rev-parse "$c2"
```

```text
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
7e14cb55844a4eb93e30bc42f1ac08ad4247fb93
d7575740e5df434c0574fd0443dc28bd639896ec
```

Switching `HEAD` to a branch that has no commits:

```sh
mygit symbolic-ref HEAD refs/heads/dev
cat .git/HEAD
mygit symbolic-ref HEAD
mygit rev-parse HEAD || echo "exit=$?"
```

```text
ref: refs/heads/dev
refs/heads/dev
exit=1
```

### What this project leaves out

Real Git also has tags (`refs/tags/`), remote branches, `packed-refs` (many refs in one file, created by `git gc`), the reflog, abbreviated ids and expressions such as `HEAD~1`. None are needed here, and `mygit` never creates them, so its repositories stay readable by both tools. If you run `git gc` on a `mygit` repository, Git packs refs and objects into formats `mygit` does not read.

### Implementation direction

- Write a `resolve(name)` function now; `log` and `checkout` will use it.
- Strip the trailing newline when reading ref files and `HEAD`; always write it.
- Validate `update-ref`'s object type with your object reader before writing the file.

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'v1\n' > file.txt
c=$(mygit commit-tree "$(mygit write-tree)" -m 'First')
mygit update-ref refs/heads/feature/login "$c"
cat .git/refs/heads/feature/login
mygit rev-parse feature/login
mygit symbolic-ref HEAD
EOF
```

### Debugging

- **`rev-parse HEAD` prints `ref: refs/heads/main`**: you returned the content of `HEAD` without following the symbolic ref.
- **Nested branch fails**: create the parent directories of the ref file.
- **`cat .git/refs/heads/main` has no newline**: write `<id>\n`.
- **A failed `update-ref` left a file behind**: validate before writing.

### Acceptance criteria

- ✅ `update-ref` writes the commit id and a newline to `.git/refs/heads/main`.
- ✅ `rev-parse` resolves `HEAD`, a branch name, a full ref name and a full id.
- ✅ `symbolic-ref HEAD` prints the branch ref `HEAD` points to.
- ✅ Updating the branch again moves it; `HEAD` follows because it points to the branch.
- ✅ Branch names with `/` create subdirectories under `refs/heads`.
- ✅ `symbolic-ref HEAD refs/heads/dev` rewrites `HEAD`; `rev-parse HEAD` then fails (unborn branch).
- ✅ A `HEAD` holding an id resolves directly; `symbolic-ref HEAD` then fails.
- ✅ `update-ref` with an id without an object fails with exit code 1 and creates no ref.
- ✅ A branch can only point to a commit: a tree id fails with exit code 1.
- ✅ `rev-parse` of an unknown name fails with exit code 1.
