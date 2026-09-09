## Signed Token Verification (Constant-Time Verification)

A ubiquitous application of HMAC is signed authentication tokens (like JWTs). Verifying tokens requires checking signatures without leaking timing side-channels.

### Mental Model: Verification Pipeline

1. Read `key` and `payload`.
2. Compute expected tag: `expectedTag = HMAC-SHA-256(key, payload)`.
3. Compare against `tagHex`. Return boolean `valid`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "verify"`, `key`, `payload`, and `tagHex`. Output verification status `valid`.

#### Input Format

```json
{
  "op": "verify",
  "key": "secret",
  "payload": "user=7",
  "tagHex": "f1e5fc74182d5d7550bd0bf416add2187cfeb4e5071b221f3ebd018c5a67ea47"
}
```

#### Output Format

```json
{
  "valid": true
}
```

### Step-by-Step Implementation Guide

1. **Compute expected HMAC**: Run HMAC-SHA-256 over `payload` with `key`.
2. **Compare tags**: Validate equality against `tagHex`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Validates authentic signed tokens with `valid: true`.
- ✅ Rejects tampered payloads or invalid tags with `valid: false`.
