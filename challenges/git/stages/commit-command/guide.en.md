## Commit command

You now have every piece of a commit: `write-tree` makes the snapshot, `commit-tree` records it, `update-ref` moves the branch, and `HEAD` tells you which branch. [`git commit`](https://git-scm.com/docs/git-commit "Records a snapshot of the project and advances the current branch") is these plumbing steps in one command. Build `mygit commit -m` from them.

### Mental model

```mermaid
---
title: What mygit commit does
---
flowchart TD
  wt["write-tree: snapshot the working directory"] --> parent{"does HEAD resolve to a commit?"}
  parent -->|yes| same{"same tree as that commit?"}
  same -->|yes| stop["error: nothing to commit"]
  same -->|no| child["commit-tree with -p parent"]
  parent -->|no, unborn branch| root["root commit (no parent)"]
  child --> move["move the branch HEAD points to<br/>(or HEAD itself if detached)"]
  root --> move
  move --> print["print the summary line"]
```

### No staging area

Real `git commit` records the **index**, which you fill with `git add`. `mygit` has no index (see `write-tree`), so `mygit commit -m <message>` records the whole working directory: new files, changes and deletions all go in. It behaves like `git add -A` followed by `git commit --cleanup=verbatim -m <message>`, and produces the same commit ids.

### The contract: `mygit commit -m <message>`

1. Snapshot the working directory exactly as `write-tree` does.
2. Find the parent: with a symbolic `HEAD`, the commit of that branch if the branch exists (if not, this is a **root commit**); with a detached `HEAD`, the id in `HEAD`.
3. If there is a parent and its tree equals the new tree, fail with exit code 1 (`nothing to commit, working tree clean`) and change nothing. A root commit of an empty working directory (the empty tree) also fails.
4. Create the commit with the identity variables and message rules of `commit-tree`, with the parent found in step 2 (or none).
5. Move the branch `HEAD` points to (creating its file if needed), or write the new id into `HEAD` if it is detached.
6. Print one line:

```text
[<branch> (root-commit) <first 7 hex>] <subject>     for a root commit
[<branch> <first 7 hex>] <subject>                   otherwise
```

`<branch>` is the ref name without `refs/heads/` (`main`, `feature/login`), or `detached HEAD`. `<subject>` is the first line of the message. This is the first line `git commit` prints; Git's extra summary lines are not part of the contract.

`-m <message>` is required and must be the only option. Errors exit with code 1.

### Example

```sh
mygit init
printf 'hello\n' > hello.txt
mkdir docs
printf '# Docs\n' > docs/index.md
mygit commit -m 'Initial commit'
cat .git/refs/heads/main
mygit cat-file -p "$(mygit rev-parse HEAD)"
```

```text
Initialized empty Git repository in .git/
[main (root-commit) 26fccfd] Initial commit
26fccfdc7859f3bb6a5ab43a34047513141e6f77
tree 410fdc7c774cd0d57a76b4ac567a51637549aa03
author Ada Lovelace <ada@example.com> 1700000000 +0000
committer Ada Lovelace <ada@example.com> 1700000000 +0000

Initial commit
```

(The scenario exports the six identity variables first, as in the previous stages.)

With a detached `HEAD` the commit goes into `HEAD` and `main` stays where it was:

```text
[main (root-commit) 6dd5861] On main
[detached HEAD 37eda61] Experiment
37eda61d06aa7d45131764cafe523d6a774bc08a
37eda61d06aa7d45131764cafe523d6a774bc08a
main unchanged
```

### Implementation direction

- Do not shell out to your other commands: call the same functions they use (snapshot, build commit, write ref).
- Decide symbolic vs detached once, from `HEAD`, and use that decision both for the parent and for what to update.
- The abbreviation is always the first 7 characters of the id. (Real Git lengthens it only when 7 characters are ambiguous, which never happens in these tests.)

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'hello\n' > hello.txt
mygit commit -m 'Initial commit'
printf 'hello, world\n' > hello.txt
mygit commit -m 'Greet the world'
mygit commit -m 'Nothing changed' || echo "exit=$?"
EOF
```

With Git installed, the same scenario using `git add -A && git commit -m …` prints the same summary lines.

### Debugging

- **Second commit has no `parent` line**: you read `HEAD` but did not follow it to the branch file.
- **`main` moved on a detached commit**: write the id into `HEAD`, not into a branch.
- **`[refs/heads/main …]`**: strip the `refs/heads/` prefix.
- **Deleted files still appear in the commit**: the snapshot must come from the current directory, not from the parent's tree.

### Acceptance criteria

- ✅ `commit -m` snapshots the files, prints `[main (root-commit) <7 hex>]` and creates `refs/heads/main`.
- ✅ The next commit uses the current branch's commit as parent and moves the branch.
- ✅ Each commit records the whole working directory: added, changed and deleted files.
- ✅ `commit` updates the branch `HEAD` points to and prints its short name.
- ✅ With a detached `HEAD` the new id goes into `HEAD` and no branch moves.
- ✅ Committing an unchanged tree fails with exit code 1 and leaves the branch alone.
- ✅ A first commit of an empty working directory fails with exit code 1.
- ✅ `commit` without `-m` fails with exit code 1.
