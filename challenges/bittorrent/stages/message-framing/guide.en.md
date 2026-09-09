## Peer Message Framing

Post-handshake communication uses a 4-byte length prefix:

- If length is `0`: **keep-alive** message.
- If length $> 0$: First byte is `id`, remaining `length - 1` bytes are `payloadHex`.

### Mental Model: Chunk Reassembly

Messages may be split across network chunks (`chunksHex`). The framer buffers incoming hex, consumes complete messages, and leaves partial data in `remainingHex`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "frame-messages"` and `chunksHex`. Extract completed `messages` and keep leftovers in `remainingHex`.

#### Input Format

```json
{
  "op": "frame-messages",
  "chunksHex": ["00000001", "020000000000"]
}
```

#### Output Format

```json
{
  "messages": [{ "id": 2, "payloadHex": "" }, { "keepAlive": true }],
  "remainingHex": ""
}
```

### Step-by-Step Implementation Guide

1. **Concatenate**: Join `chunksHex`.
2. **Loop parsing**:
   - While buffer has at least 8 hex chars (4-byte length prefix):
     - If length is 0: append `{"keepAlive": true}`, advance 8 chars.
     - If buffer has full message (`8 + len * 2` chars): extract `id` and `payloadHex`, advance cursor.
     - Else: break loop (partial data).
3. **Emit output**: Print JSON with `messages` and `remainingHex`.

### Acceptance Criteria

- ✅ Correctly parses length-prefixed messages.
- ✅ Handles keep-alive packets.
- ✅ Retains incomplete frames in `remainingHex`.
