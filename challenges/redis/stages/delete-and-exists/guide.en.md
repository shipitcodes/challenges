## Inspection and Deletion: DEL and EXISTS

In this stage, you will implement key inspection and multi-key deletion with deterministic count replies.

### Mental Model: Counting Affected Keys

Both `DEL` and `EXISTS` accept one or more keys and return an integer RESP reply (`:N\r\n`):

- **DEL k1 k2 ...**: Removes specified keys that exist in the store. Returns the **number of keys actually removed** (`:N\r\n`).
- **EXISTS k1 k2 ...**: Counts how many of the specified keys exist in the store (`:N\r\n`).

### Your Goal in this Stage

Extend your command dispatcher to handle variable argument lists for `DEL` and `EXISTS`.

#### Input Format

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "1"],
    ["DEL", "a", "b"],
    ["EXISTS", "a", "b"]
  ]
}
```

#### Output Format

```json
{
  "replies": ["+OK\r\n", ":1\r\n", ":0\r\n"]
}
```

### Step-by-Step Implementation Guide

1. **Implement `DEL`**:
   - Loop through arguments `cmd.slice(1)`.
   - For each key, if present in store, delete it and increment `deletedCount`.
   - Return `":" + deletedCount + "\r\n"`.
2. **Implement `EXISTS`**:
   - Loop through arguments, counting how many keys exist in store.
   - Return `":" + count + "\r\n"`.
3. **Emit output**: Print JSON object with `replies`.

### Acceptance Criteria

- ✅ `DEL` deletes existing keys and returns accurate count.
- ✅ `DEL` on non-existent keys is idempotent.
- ✅ `EXISTS` counts existing keys accurately.
