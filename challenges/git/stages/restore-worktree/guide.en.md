## Restore the worktree

Until now information has flowed one way: from the working directory into objects. Now reverse it. [`git restore`](https://git-scm.com/docs/git-restore "Restores working tree files from a commit") throws away local changes by rewriting files from a snapshot. With it you have the core of "going back": reading a commit's tree and materializing it as real files with the right content and permissions. `checkout`, in the next stage, is built on top of it.

### Mental model

1. Resolve `HEAD` to a commit and take its tree.
2. **Flatten** the tree into a map `path → (mode, blob id)`, exactly the list `ls-tree -r` prints.
3. Select the paths the user asked for.
4. For each selected path, write the blob's bytes to the file and set its permissions from the mode.

```text
HEAD → commit → tree ─┬─ notes.txt       100644 blob 8ff8233…  → write notes.txt
                      ├─ run.sh          100755 blob 85ba14d…  → write run.sh + chmod 755
                      └─ src/lib/util.c  100644 blob 3759e93…  → mkdir src/lib, write util.c
```

### Pathspecs

Each argument is a **pathspec**, relative to the workspace root:

- `.` matches every file in the snapshot;
- a file path (`notes.txt`, `src/main.c`) matches that file;
- a directory path (`src`, `src/lib/`; a trailing `/` is optional) matches every file below it.

Matching uses whole path components: `src/l` does **not** match `src/lib/util.c`. Glob patterns such as `*.txt` are not supported.

### The contract: `mygit restore <pathspec>...`

- At least one pathspec is required, and `HEAD` must resolve to a commit; otherwise it fails with exit code 1.
- All pathspecs are checked **before** touching any file. If one matches nothing in `HEAD`, it fails with exit code 1 (`pathspec 'missing.txt' did not match any file(s) known to git`) and no file is changed, not even those matched by the other pathspecs.
- For every matched file: create missing parent directories, write the blob content, and set the permissions to `0755` for mode `100755` or `0644` for mode `100644`.
- It never deletes anything: files that are not in `HEAD` (untracked) are left alone.
- It prints nothing on success.

Without an index this is exactly what `git restore <pathspec>` does when the index matches `HEAD`, which is always the case for a repository written by `mygit`.

### Example

After two commits (the second one changed `notes.txt` to `final`), the scenario breaks a few things and restores everything:

```sh
printf 'oops\n' > notes.txt
rm src/main.c
printf 'scratch\n' > scratch.txt
mygit restore .
ls
cat notes.txt src/main.c scratch.txt
```

```text
notes.txt
run.sh
scratch.txt
src
final
main
scratch
```

`notes.txt` comes back with the **latest** commit's content, `src/main.c` is recreated, and the untracked `scratch.txt` survives.

### Edge cases

- Writing a file does not change the permissions of an existing file, so `chmod` explicitly: after `chmod -x run.sh` or `chmod +x notes.txt`, `restore` must put both back as the tree says.
- Recreate deleted directories (`rm -r src` followed by `restore src`).
- A pathspec that names part of a component (`src/l`) is an error, but `src/lib/` works.

### Implementation direction

- Write `flatten(tree)` returning `path → (mode, id)`; `checkout` will use it on two commits.
- Collect the selected paths for all pathspecs first, failing on the first pathspec that matches nothing; only then write.
- Use [permissions](ref:chmod "Changes a file's permission bits") after writing each file.

### Test locally

```sh
sh harness/run.sh <<'EOF'
export GIT_AUTHOR_NAME='Ada Lovelace' GIT_AUTHOR_EMAIL='ada@example.com' GIT_AUTHOR_DATE='1700000000 +0000'
export GIT_COMMITTER_NAME='Ada Lovelace' GIT_COMMITTER_EMAIL='ada@example.com' GIT_COMMITTER_DATE='1700000000 +0000'
mygit init
mkdir -p src/lib
printf 'util\n' > src/lib/util.c
printf 'draft\n' > notes.txt
mygit commit -m 'First' > /dev/null
rm -r src
printf 'oops\n' > notes.txt
mygit restore src notes.txt
find src | sort
cat notes.txt
EOF
```

### Debugging

- **Restored content is from the first commit**: you resolved `main`'s first commit or a fixed id instead of `HEAD`.
- **Some files changed even though the command failed**: validate every pathspec before writing.
- **`src/l` restored `src/lib`**: compare whole components (`path == spec` or `path` starts with `spec + "/"`).
- **Execute bit not restored**: set the permissions explicitly after writing.

### Acceptance criteria

- ✅ `restore <file>` puts back the content from `HEAD` (the latest commit, not the first).
- ✅ `restore` recreates a deleted file.
- ✅ A directory pathspec restores every file below it, recreating subdirectories.
- ✅ `restore .` restores every tracked file and leaves untracked files alone.
- ✅ `restore` resets the execute bit to what the tree records.
- ✅ If any pathspec matches nothing, `restore` fails with exit code 1 before touching any file.
- ✅ A pathspec matches whole path components: `src/l` does not match `src/lib`.
- ✅ `restore` in a repository without commits fails with exit code 1.
- ✅ `restore` without pathspecs fails with exit code 1.
