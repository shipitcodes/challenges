## Lists: LPUSH, RPUSH, and LRANGE

Redis lists are ordered sequences of strings optimized for head and tail operations.

### Mental Model: Head/Tail Push and Negative Slicing

- **LPUSH <key> <v1> ...**: Prepends elements to the head of the list. Returns new list length (`:N\r\n`).
- **RPUSH <key> <v1> ...**: Appends elements to the tail of the list. Returns new list length (`:N\r\n`).
- **LRANGE <key> <start> <stop>**: Retrieves elements in the specified range as a RESP array (`*N\r\n...`).
  - Supports **negative indices** (`-1` is last element).
  - Out-of-bounds indices are clamped gracefully.

### Your Goal in this Stage

Add list data structures and implement `LPUSH`, `RPUSH`, and `LRANGE`.

#### Input Format

```json
{
  "op": "execute",
  "commands": [
    ["RPUSH", "q", "a", "b"],
    ["LPUSH", "q", "z"],
    ["LRANGE", "q", "0", "-1"]
  ]
}
```

#### Output Format

```json
{
  "replies": [":2\r\n", ":3\r\n", "*3\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n"]
}
```

### Step-by-Step Implementation Guide

1. **List storage**: Store list values as native arrays tagged with type `"list"`.
2. **LPUSH / RPUSH**:
   - Check for `WRONGTYPE` conflicts.
   - Insert items at head (`LPUSH`) or tail (`RPUSH`).
   - Return new length: `":" + len + "\r\n"`.
3. **LRANGE**:
   - Parse start and stop indices, handling negative offsets.
   - Slice elements and serialize as RESP array.
4. **Emit output**: Print JSON object with `replies`.

### Acceptance Criteria

- ✅ `LPUSH` and `RPUSH` update lists and report lengths correctly.
- ✅ `LRANGE` handles index normalization and negative slicing.
- ✅ Rejects operations on non-list keys with `WRONGTYPE`.
