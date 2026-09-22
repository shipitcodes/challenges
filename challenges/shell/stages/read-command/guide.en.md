## Read Commands and Basic Tokenization

A Unix shell's REPL starts by reading a command line from input and splitting it into argument tokens (`argv`).

### Mental Model: Tokenizing argv

- A line like `ls -la /usr/bin` splits into tokens: `argv[0] = "ls"`, `argv[1] = "-la"`, `argv[2] = "/usr/bin"`.
- Consecutive whitespace and trailing newlines are stripped.
- Blank lines are ignored.

### Your Goal in this Stage

Tokenize command lines for `op: "read-command"`.

#### Input Format

```json
{
  "op": "read-command",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "read-command",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "read-command"` and `fixture`.
2. **Tokenize**: Split whitespace-delimited arguments.
3. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Tokenizes command arguments correctly.
- ✅ Strips redundant whitespace.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
