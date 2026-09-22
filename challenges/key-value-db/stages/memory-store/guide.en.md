## In-Memory Key-Value Store (Put, Get, Delete)

A key-value engine manages byte-string key and value pairs. In this foundational stage, build an in-memory dictionary handling insertion, retrieval, and deletion.

### Mental Model: Core Operations

- **Put(key, value)**: Binds key to value; overwrites preexisting values.
- **Get(key)**: Fetches value; returns missing indicator if absent.
- **Delete(key)**: Unbinds key idempotently.

### Your Goal in this Stage

Implement `op: "memory-store"` providing read-your-writes in-memory semantics.

#### Input Format

```json
{
  "op": "memory-store",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "memory-store",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "memory-store"` and `fixture`.
2. **Dictionary operations**: Maintain `Map` of key-value associations.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Accurate `put`, `get`, and `delete` semantics.
- ✅ Rejects invalid input with non-zero exit code.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
