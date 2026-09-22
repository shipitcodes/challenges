## In-Memory Vector Store

Vector databases persist dense numeric embeddings keyed by string IDs alongside optional metadata dictionaries. In this stage, you build foundational `upsert` and `delete` operations while enforcing uniform vector dimensions.

### Mental Model: Dimensional Uniformity and Storage

- The dimension is locked by the first successfully inserted vector.
- Mismatched vector lengths trigger:
  `{"error": "dimension mismatch: expected <D>, got <D2>"}`.
- **Upsert**: Inserts or replaces vector and metadata, returning `{"ok": true, "id": id}`.
- **Delete**: Removes record, returning `{"ok": true, "deleted": true}`.

### Your Goal in this Stage

Process newline-delimited JSON commands over **stdin** and emit matching responses on **stdout**.

#### Input Format

```json
{"op":"upsert","id":"a","vector":[1,2],"metadata":{"kind":"doc"}}
{"op":"delete","id":"a"}
```

#### Output Format

```json
{"ok":true,"id":"a"}
{"ok":true,"deleted":true}
```

### Step-by-Step Implementation Guide

1. **Parse lines**: Read JSON command line by line.
2. **Handle `upsert`**:
   - Initialize fixed dimension from first inserted vector.
   - Reject vectors with differing length.
   - Store record and return `{"ok": true, "id": id}`.
3. **Handle `delete`**: Remove record and return `{"ok": true, "deleted": true}`.

### Acceptance Criteria

- ✅ Upserts and deletes records.
- ✅ Enforces uniform vector dimensionality.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
