## Initialize the repository

Over this project you will build `mygit`, a command-line program that reads and writes repositories in **exactly the same format as Git**: the same objects, the same SHA-1 ids, the same bytes. At the end, real `git log`, `git cat-file` and `git fsck` can open what your program writes. The first command is the one that creates an empty repository: [`init`](https://git-scm.com/docs/git-init "Creates an empty Git repository or reinitializes an existing one").

### How your program is run

Every test is a small **POSIX `sh` script** (a _scenario_). The harness in your starter (`harness/run.sh`, do not modify it) does the following for each test:

1. creates an empty temporary directory and makes it the current directory;
2. puts your program on the `PATH` under the name `mygit`;
3. sets `LC_ALL=C`, `TZ=UTC` and a temporary `HOME`, and clears every `GIT_*` identity variable;
4. runs the scenario with `sh -e` (it stops at the first command that fails) and stdin `/dev/null`;
5. deletes the directory and exits with the scenario's status.

The test compares the scenario's **complete stdout** byte for byte, and its exit code. So `mygit` is a real CLI: it receives its arguments in [argv](ref:argv "Arguments passed to the process"), works on files in the current directory, and each invocation is a new process. Nothing is kept in memory between commands: all state lives in `.git/`.

When a scenario expects a failure, it writes `mygit … || echo "exit=$?"`: your error does not stop the scenario, and `exit=1` appears in the output.

### Conventions for the whole project

- Successful output goes to stdout, each line ends with `\n`.
- **Errors**: one line starting with `error: ` on stderr, nothing else on stdout, exit code `1`. The wording after `error: ` is up to you unless a guide says otherwise.
- `mygit` always works on `./.git` in the **current directory**. It does not look for `.git` in parent directories (real Git does; this project doesn't need it).
- Running `mygit` without a command, or with a command that does not exist, is an error.

### What a repository is

A Git repository needs very little to be recognized as one:

```mermaid
---
title: The minimal .git directory
---
flowchart TD
  git[".git/"] --> head["HEAD<br/>ref: refs/heads/main"]
  git --> objects["objects/<br/>(content-addressed store)"]
  git --> refs["refs/"]
  refs --> heads["heads/<br/>(one file per branch)"]
```

- `objects/` will hold every blob, tree and commit, named by its hash.
- `refs/heads/` will hold branches: small text files containing a commit id.
- `HEAD` says which branch you are on. In a new repository it points to `main`, a branch that does not exist yet (an _unborn_ branch).

Real `git init` also creates `config`, `description`, `hooks/` and `info/`. They are optional, and real Git opens a repository without them. `mygit init` creates **exactly** the five entries in this contract and nothing else.

### The contract: `mygit init`

`mygit init` takes no arguments and:

1. creates `.git/`, `.git/objects/`, `.git/refs/` and `.git/refs/heads/` if they are missing;
2. writes `.git/HEAD` with the content `ref: refs/heads/main\n` **only if it does not exist**;
3. prints `Initialized empty Git repository in .git/` when `.git` did not exist before, or `Reinitialized existing Git repository in .git/` when it did. Reinitializing never overwrites `HEAD` or touches objects.

It must not modify files outside `.git`.

### Example

```sh
mygit init
find .git | sort
cat .git/HEAD
```

```text
Initialized empty Git repository in .git/
.git
.git/HEAD
.git/objects
.git/refs
.git/refs/heads
ref: refs/heads/main
```

Running it again in a repository whose `HEAD` was changed to `ref: refs/heads/dev` prints `Reinitialized existing Git repository in .git/` and leaves `HEAD` as `ref: refs/heads/dev`.

Real Git prints the absolute path of the repository. `mygit` prints `.git/` so the output does not depend on the temporary directory.

### Implementation direction

- Dispatch on the first argument and pass the rest to a function per command; you will add a command in almost every stage.
- Decide "initialized" or "reinitialized" by checking whether `.git` existed **before** creating anything.
- Create directories with your language's "create with parents, do not fail if it exists" operation.
- Keep error handling in one place: a function that prints `error: …` to stderr and exits with `1`.

### Test locally

From your project root (build first if your track has a `build` line in `shipcode.yml`):

```sh
sh harness/run.sh <<'EOF'
mygit init
find .git | sort
cat .git/HEAD
EOF
```

The unfinished starter fails this on purpose: it answers every command with `error: implementa el comando '…'` and exit code 1. When your output matches, run `shipcode test`; when it passes, `shipcode submit`.

### Debugging

- **Empty output**: `mygit init` failed and `sh -e` stopped the scenario. Look at stderr.
- **Extra lines in `find`**: you created more than the five entries (for example `config` or `refs/tags`).
- **HEAD without final newline**: `cat` shows the same text but the bytes differ; write `ref: refs/heads/main\n`.
- **Reinit test fails**: you overwrite `HEAD` unconditionally, or you decide the message after creating `.git`.

### Acceptance criteria

- ✅ `init` creates exactly `.git/HEAD`, `.git/objects`, `.git/refs` and `.git/refs/heads`, with `HEAD` pointing to `main`.
- ✅ A second `init` reports the reinitialization and keeps `HEAD` and existing objects.
- ✅ `init` in a directory with files leaves them untouched.
- ✅ An unknown command fails with `error:` on stderr and exit code 1, before and after `init`, without creating `.git`.
- ✅ `mygit` without a command fails the same way.
