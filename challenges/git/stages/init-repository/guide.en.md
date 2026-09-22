## Initialize the Repository (.git)

Git stores its entire version database (history, branches, and content objects) within a hidden `.git` directory at the repository root. In this stage, you create the filesystem scaffold required for a functional Git repository.

### Mental Model: The .git Anatomy

A freshly initialized Git repository requires:

- `.git/objects/`: Houses content-addressed blob, tree, and commit objects.
- `.git/refs/heads/`: Holds branch pointers.
- `.git/HEAD`: A symbolic reference targeting the initial default branch:
  `ref: refs/heads/main\n`

### Your Goal in this Stage

Read an `init-repository` JSON command from **stdin**, ensure the `.git` scaffold exists, and emit a capability success payload.

#### Input Format

```json
{
  "op": "init-repository",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "init-repository",
  "status": "ok"
}
```

If input contains invalid JSON, an unknown `op`, or omits `fixture`, emit `error` to **stderr** and exit with code 1.

### Step-by-Step Implementation Guide

1. **Parse and validate input**: Verify `op === "init-repository"` and present `fixture`.
2. **Create directories**: Recursively ensure `.git/objects` and `.git/refs/heads` exist.
3. **Write HEAD pointer**: Write `ref: refs/heads/main\n` to `.git/HEAD`.
4. **Emit output**: Print JSON status object to stdout with trailing newline.

### Acceptance Criteria

- ✅ Initializes `.git/objects` and `.git/refs/heads`.
- ✅ Sets `.git/HEAD` to `ref: refs/heads/main\n`.
- ✅ Rejects invalid input with non-zero exit code.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
