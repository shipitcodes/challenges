## TTL cache

Cache results until expiry, use injected time, and never reuse expired responses. Keep the capabilities from earlier stages working.

### Observable contract

The harness uses JSON and represents DNS packets as lowercase hexadecimal. Network exchanges are modelled with responses supplied in the request so assessment stays deterministic.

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

must produce exactly:

```json
{ "results": [null, "192.0.2.1", null] }
```

Output is compact JSON followed by a newline. Invalid input leaves stdout empty, writes a diagnostic containing `error` to stderr, and exits non-zero.

### Implementation

Keep encoding, validation, and traversal separate. Check every length before advancing the cursor, interpret integers in network byte order, and bound all pointer or reference following. Fixtures replace transport only: the logic must later be reusable with real UDP.

Also test truncated packets, overlong labels, out-of-range offsets, and cycles. Do not use the system DNS resolver for the mechanism taught in this stage.

### Acceptance criteria

- The example matches byte for byte.
- Malformed data fails in a controlled way.
- Record and result ordering is deterministic.
