## Compact Peer List Decoding

With `compact=1`, trackers return a binary string where each peer occupies **6 bytes**: 4 bytes for the IPv4 address and 2 bytes for the big-endian port.

### Mental Model: 6 Bytes per Peer

Each 6-byte slice (12 hex characters):
`"7f0000011ae1"`:

- **IPv4 (4 bytes / 8 hex chars)**: `7f 00 00 01` -> `127.0.0.1`
- **Port (2 bytes / 4 hex chars)**: `1ae1` -> `6881`

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "compact-peers"` and a `hex` string. Decode all peer `[ip, port]` tuples.

#### Input Format

```json
{
  "op": "compact-peers",
  "hex": "7f0000011ae17f0000011ae2"
}
```

#### Output Format

```json
{
  "peers": [
    ["127.0.0.1", 6881],
    ["127.0.0.1", 6882]
  ]
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Length must be a multiple of 12.
2. **Loop 12-char chunks**:
   - Decode four 1-byte decimal octets.
   - Decode 2-byte big-endian port integer.
   - Append `[ip, port]` to `peers`.
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Converts 6-byte binary slices into `[ip, port]` entries.
- ✅ Decodes big-endian port values.
