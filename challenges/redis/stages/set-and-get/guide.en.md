## Key-Value Storage: SET and GET

The core identity of Redis is an in-memory key-value store. In this stage, you will implement mutable state to support `SET` and `GET`.

### Mental Model: The Data Dictionary

Redis keeps a dictionary mapping string keys to stored values:

- **SET <key> <value>**: Stores or overwrites the key's value. Always responds with simple string `+OK\r\n`.
- **GET <key>**:
  - If found: returns value formatted as bulk string `$<len>\r\n<val>\r\n`.
  - If not found: returns RESP null bulk string `$-1\r\n`.

### Your Goal in this Stage

Process a sequence of `commands` containing `SET` and `GET`, maintaining store mutations across the batch.

#### Input Format

```json
{
  "op": "execute",
  "commands": [
    ["SET", "a", "1"],
    ["GET", "a"],
    ["GET", "b"]
  ]
}
```

#### Output Format

```json
{
  "replies": ["+OK\r\n", "$1\r\n1\r\n", "$-1\r\n"]
}
```

### Step-by-Step Implementation Guide

1. **Initialize store**: Create a dictionary/map structure (`store = {}`).
2. **Execute commands sequentially**:
   - Normalize command name to uppercase.
   - **SET key value**: Set `store[key] = value`. Reply `"+OK\r\n"`.
   - **GET key**: If present, reply with bulk string. If missing, reply with `"$-1\r\n"`.
3. **Preserve prior commands**: Keep `PING` and `ECHO` operational.
4. **Emit output**: Print JSON object with `replies` to stdout.

### Acceptance Criteria

- ✅ `SET` updates store and returns `+OK\r\n`.
- ✅ `GET` retrieves stored value or returns `$-1\r\n`.
- ✅ Key overwriting operates cleanly.
