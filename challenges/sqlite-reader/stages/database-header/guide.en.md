## SQLite Database Header (Magic String and Page Size)

SQLite 3 databases begin with an exact 100-byte file header governing file-wide configuration.

### Mental Model: First 100 Bytes Layout

- **Magic String (bytes 0..15)**: Exact null-terminated ASCII string `"SQLite format 3\000"`.
- **Page Size (bytes 16..17)**: 16-bit big-endian integer.
  - Value `1` denotes $65536$ ($2^{16}$) bytes. Otherwise standard values (e.g. 4096).

### Your Goal in this Stage

Validate the SQLite header for `op: "database-header"`.

#### Input Format

```json
{
  "op": "database-header",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "database-header",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "database-header"` and `fixture`.
2. **Read header**: Verify 16-byte magic string and decode page size.
3. **Emit output**: Print JSON response to stdout.

### Acceptance Criteria

- ✅ Verifies magic string `SQLite format 3\0`.
- ✅ Decodes big-endian page size.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
