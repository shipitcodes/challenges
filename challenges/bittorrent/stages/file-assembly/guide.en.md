## Final assembly

Place verified pieces at exact offsets, trim the last one, and report stable progress. The implementation is cumulative and must preserve earlier operations.

### Observable contract

The harness reads JSON and represents binary data as hexadecimal. Tracker and peer replies are supplied as fixtures to avoid external networking and randomness.

```json
{
  "op": "assemble-file",
  "length": 8,
  "pieceLength": 3,
  "pieces": [
    [2, "6768"],
    [0, "616263"],
    [1, "646566"]
  ]
}
```

produces exactly:

```json
{ "hex": "6162636465666768", "completed": 3, "total": 3 }
```

Emit compact JSON and a final newline. Invalid requests leave stdout empty, include `error` on stderr, and exit non-zero.

### Implementation

Keep binary data as bytes: do not turn hashes, peer IDs, or pieces into text except where the protocol says so. Separate framing, peer state, scheduling, and integrity. Verify lengths and hashes before publishing a piece as complete.

Walk through the fixture by offsets and test fragmentation, duplicate messages, timeouts, and peers advertising inconsistent data. Tests do not use the Internet; connect the same logic to real sockets outside the harness.

### Acceptance criteria

- The representative case produces the exact output.
- No unverified data reaches the final file.
- Scheduling is deterministic for the same input.
