## Key Time-To-Live: EXPIRE and TTL

Redis allows setting key expiration times. In this stage, you will implement `EXPIRE` and `TTL` using deterministic simulated timestamps.

### Mental Model: Timestamp Calculation and TTL States

The harness provides a virtual clock `nowMs` to guarantee reproducibility:

- **EXPIRE <key> <seconds>**: Sets expiration at `nowMs + seconds * 1000`. Returns `:1\r\n` if key exists, else `:0\r\n`.
- **TTL <key>**:
  - Key does not exist or expired: returns `:-2\r\n`.
  - Key exists without expiry: returns `:-1\r\n`.
  - Key has active expiry: returns remaining seconds as integer `:<seconds>\r\n`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "execute-at"`, virtual clock `nowMs`, and `commands`. Process operations and calculate TTL.

#### Input Format

```json
{
  "op": "execute-at",
  "nowMs": 1000,
  "commands": [
    ["SET", "a", "x"],
    ["EXPIRE", "a", "2"],
    ["TTL", "a"]
  ]
}
```

#### Output Format

```json
{
  "replies": ["+OK\r\n", ":1\r\n", ":2\r\n"]
}
```

### Step-by-Step Implementation Guide

1. **Track expiration**: Attach an optional timestamp `expiresAt` to keys.
2. **Lazy eviction**: Before accessing a key, check if `nowMs >= expiresAt`. If so, evict it.
3. **Handle EXPIRE**: Set expiry timestamp or return 0 if key is absent.
4. **Handle TTL**: Check existence and expiry, returning -2, -1, or remaining seconds.
5. **Emit output**: Print JSON object with `replies`.

### Acceptance Criteria

- ✅ `EXPIRE` sets timestamp correctly.
- ✅ `TTL` returns -2 for missing/expired, -1 for persistent, positive integer for active keys.
