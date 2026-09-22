## TTL-Based DNS Cache

To prevent redundant network requests, DNS resolvers cache resolved records for the duration of their Time-To-Live (TTL in seconds).

### Mental Model: Expiration-Aware In-Memory Cache

Processing cache actions:

- `{"put": [name, ip, ttlSeconds]}`: Stores record with `expiresAt = currentTime + ttlSeconds`. Returns `null`.
- `{"get": [name, queryTime]}`:
  - If record exists and `queryTime < expiresAt`: returns `ip`.
  - If record is missing or `queryTime >= expiresAt`: returns `null`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "cache"`, initial timestamp `now`, and `actions`. Return the array of evaluation `results`.

#### Input Format

```json
{
  "op": "cache",
  "now": 100,
  "actions": [
    { "put": ["a.test", "192.0.2.1", 30] },
    { "get": ["a.test", 120] },
    { "get": ["a.test", 131] }
  ]
}
```

#### Output Format

```json
{
  "results": [null, "192.0.2.1", null]
}
```

### Step-by-Step Implementation Guide

1. **Cache map**: Initialize map tracking `{ ip, expiresAt }`.
2. **Process actions**:
   - For `put`: calculate `expiresAt = currentTime + ttl`, store, and append `null` to results.
   - For `get`: verify freshness against `queryTime`. Append IP or `null`.
3. **Emit output**: Print JSON object with `results`.

### Acceptance Criteria

- ✅ Stores records with TTL expiration timestamps.
- ✅ Serves valid cached entries.
- ✅ Evicts or suppresses expired records.

## Clock and expiration boundary

`currentTime` starts at `now`. Each `get: [name, queryTime]` advances it to `queryTime`; times must be nondecreasing. Each `put` uses the current clock. An entry is valid only while `currentTime < expiresAt`; it expires at equality. A zero TTL expires immediately.
