## Safe checkout

The last piece: switching. [`git checkout`](https://git-scm.com/docs/git-checkout "Switches branches or detaches HEAD, updating the working tree") moves you to another branch or commit by rewriting the working directory to match its snapshot and repointing `HEAD`. You already have the parts (`resolve`, `flatten`, writing files with modes from `restore`). What is new is **safety**: checkout must never destroy work that is not saved in any commit.

### What has to change

Compare the snapshot you are on (`HEAD`, call it **H**) with the target (**T**), path by path. Only paths where they differ need to change; everything else, including your local edits to those files and untracked files, is left alone.

| H vs T for a path | Working copy of the path                  | Result                                      |
| ----------------- | ----------------------------------------- | ------------------------------------------- |
| equal             | anything                                  | untouched (local edits survive)             |
| different         | missing                                   | take T (write it, or nothing if T lacks it) |
| different         | equal to H (content and mode)             | take T: write it, or delete it              |
| different         | different from H, or untracked (not in H) | **conflict**: abort                         |

"Equal" compares the mode and the blob id; for the working copy, hash the file as `hash-object` would (without writing) and take the mode from its execute bit. This is the rule real Git applies when the index matches `HEAD`, including two cases that surprise people and that the tests check: a local edit that already equals the target's version still blocks (checkout only trusts what is in commits), and a file you deleted locally never blocks.

```mermaid
---
title: The decision for each path that differs between H and T
---
flowchart TD
  p["path differs between H and T"] --> exists{"does the working file exist?"}
  exists -->|no| take["take T"]
  exists -->|yes| clean{"equal to H?"}
  clean -->|yes| take
  clean -->|"no, or not in H"| conflict["conflict: report it"]
```

### The contract: `mygit checkout <target>`

1. **Target**: if `.git/refs/heads/<target>` exists, it is a branch. Otherwise it must be the full 40-hex id of an existing commit (detached checkout). Anything else fails with exit code 1.
2. If `<target>` is the branch `HEAD` already points to, print `Already on '<target>'` and change nothing.
3. Compute H (empty if the current branch has no commits) and T as flattened trees, and the set of paths that differ.
4. **Check before changing anything.** For every conflicting path, in sorted order, print to stderr:

```text
error: your local changes to '<path>' would be overwritten by checkout
```

and exit with code 1. No file and no ref changes.

5. **Apply**: first delete the files that T does not have, removing directories that become empty (never the workspace root); then write the files T has, with the content and permissions of their mode, creating directories.
6. **Move HEAD**: for a branch write `ref: refs/heads/<target>\n` and print `Switched to branch '<target>'`; for a commit id write the id and `\n` and print `HEAD is now at <first 7 hex> <subject>`.

### Example

`feature` changed `app.txt`, deleted `old/legacy.txt`, added `new.txt` and made `run.sh` executable. From `feature`:

```sh
mygit checkout main
find . -path ./.git -prune -o -type f -print | sort
cat app.txt
cat .git/HEAD
```

```text
Switched to branch 'main'
./app.txt
./old/legacy.txt
./run.sh
./shared.txt
v1
ref: refs/heads/main
```

`new.txt` disappeared, `old/` came back and `run.sh` is no longer executable. Checking out `feature` again removes `old/` entirely because it becomes empty.

With unsaved work in a file that differs between the branches:

```sh
printf 'unsaved work\n' > app.txt
mygit checkout main || echo "exit=$?"
cat .git/HEAD
cat app.txt
```

```text
exit=1
ref: refs/heads/feature
unsaved work
```

and stderr contains `error: your local changes to 'app.txt' would be overwritten by checkout`.

### The whole project, end to end

The last test uses everything you built: after `checkout main`, `commit` advances `main` (not `feature`), `log` shows only `main`'s history, and checking out `feature` brings its files back. If you have Git installed, try it by hand in a scratch directory and then run `git log`, `git fsck --strict` and `git status` on the result (run `git reset` first: `mygit` does not write Git's index, so without it `git status` lists every file as staged for deletion and untracked at the same time).

### Implementation direction

- Collect conflicts in one pass over the differing paths before writing anything; that is what makes checkout atomic from the user's point of view.
- Reuse `flatten` and the file writer from `restore`.
- After deleting a file, walk up its parent directories and [remove](ref:remove-dir "Removes a directory only if it is empty") them while they are empty.

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
printf 'v1\n' > app.txt
mygit commit -m 'Main version' > /dev/null
mygit update-ref refs/heads/feature "$(mygit rev-parse HEAD)"
mygit symbolic-ref HEAD refs/heads/feature
printf 'v2\n' > app.txt
printf 'new\n' > new.txt
mygit commit -m 'Feature version' > /dev/null
mygit checkout main
ls
mygit checkout feature
ls
EOF
```

### Debugging

- **Files changed but the command failed**: you wrote while checking; collect conflicts first.
- **Untracked files disappeared**: you deleted paths that are not in H; only delete paths H has and T lacks.
- **Local edits to unrelated files were lost**: you rewrote every file of T instead of only the differing ones.
- **Empty directories left behind**: remove parents after deleting files.
- **Mode not updated**: a mode-only change (`100644` ↔ `100755`) is a difference too.

### Acceptance criteria

- ✅ `checkout <branch>` rewrites the files to that commit, points `HEAD` at the branch and prints `Switched to branch`.
- ✅ Files absent from the target are deleted and directories left empty are removed.
- ✅ `checkout` sets the execute bit according to the target tree (`100644` ↔ `100755`).
- ✅ `checkout <commit id>` detaches `HEAD` and prints `HEAD is now at <7 hex> <subject>`.
- ✅ `checkout` of the current branch prints `Already on '<branch>'` and changes nothing.
- ✅ Local edits to files equal in both commits, and untracked files, survive the switch.
- ✅ If a file that differs between the commits has local changes, `checkout` fails with exit code 1 and changes nothing.
- ✅ An untracked file where the target has a file blocks the checkout.
- ✅ A locally edited file that the target does not have blocks the checkout.
- ✅ A local edit that already equals the target's version still blocks the checkout.
- ✅ A file deleted locally is not a conflict: `checkout` writes the target version.
- ✅ `checkout` of something that is neither a branch nor a commit fails with exit code 1.
- ✅ After `checkout`, `commit` advances the checked-out branch and `log` shows only its history.
