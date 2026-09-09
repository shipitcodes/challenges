## Type System and Errors: WRONGTYPE

Redis supports multiple data types per key. Executing an operation on an incompatible type (such as calling `GET` on a list) triggers a standardized `WRONGTYPE` error.

### Mental Model: RESP Error Prefix and Type Tags

RESP errors begin with a minus sign (`-`):
`-WRONGTYPE Operation against a key holding the wrong kind of value\r\n`
Crucially, a command failing with `WRONGTYPE` must leave existing data completely untouched.

### Your Goal in this Stage

Tag stored entries with their data type (e.g. `"string"` vs `"list"`) and validate type requirements before executing operations.

#### Input Format

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "x"],
    ["LPUSH", "a", "y"],
    ["GET", "a"]
  ]
}
```

#### Output Format

```json
{
  "replies": [
    "+OK\r\n",
    "-WRONGTYPE Operation against a key holding the wrong kind of value\r\n",
    "$1\r\nx\r\n"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Tag entries**: Store entries as `{ type: "string" | "list", value: ... }`.
2. **Type check**:
   - When a string command is invoked on a list key, or list command on a string key, emit:
     `"-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"`.
3. **Preserve data**: Do not mutate or overwrite keys when an error occurs.
4. **Emit output**: Print JSON object with `replies`.

### Acceptance Criteria

- ✅ Returns exact WRONGTYPE error on type collisions.
- ✅ Leaves stored values uncorrupted.
