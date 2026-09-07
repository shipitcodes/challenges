## Name compression

Follow compression pointers without losing the original offset or accepting cycles. Keep the capabilities from earlier stages working.

### Observable contract

The harness uses JSON and represents DNS packets as lowercase hexadecimal. Network exchanges are modelled with responses supplied in the request so assessment stays deterministic.

```json
{
  "op": "decode-name",
  "packetHex": "03777777076578616d706c6503636f6d0000010001c00c",
  "offset": 21
}
```

must produce exactly:

```json
{ "name": "www.example.com", "nextOffset": 23 }
```

Output is compact JSON followed by a newline. Invalid input leaves stdout empty, writes a diagnostic containing `error` to stderr, and exits non-zero.

### Implementation

Keep encoding, validation, and traversal separate. Check every length before advancing the cursor, interpret integers in network byte order, and bound all pointer or reference following. Fixtures replace transport only: the logic must later be reusable with real UDP.

Also test truncated packets, overlong labels, out-of-range offsets, and cycles. Do not use the system DNS resolver for the mechanism taught in this stage.

### Acceptance criteria

- The example matches byte for byte.
- Malformed data fails in a controlled way.
- Record and result ordering is deterministic.
