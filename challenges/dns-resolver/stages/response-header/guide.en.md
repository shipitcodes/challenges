## DNS Response Header Decoding

DNS responses return a 12-byte header with bit flags indicating success, truncation, recursion, and return codes (RCODE).

### Mental Model: Bitmasking Header Flags

From the 12 bytes (24 hex characters):

- Bytes 0-1: `id` (16-bit uint).
- Bytes 2-3: `flags` (16-bit bitfield):
  - **QR (bit 15)**: 1 for response (`response: true`).
  - **TC (bit 9)**: Truncated flag (`flags & 0x0200 !== 0`).
  - **RCODE (bits 0-3)**: Response code (`flags & 0x000F`).
- Bytes 4-5: Question count (`question`).
- Bytes 6-7: Answer count (`answer`).
- Bytes 8-9: Authority count (`authority`).
- Bytes 10-11: Additional count (`additional`).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "decode-header"` and a 24-character `hex` string. Return the structured header breakdown.

#### Input Format

```json
{
  "op": "decode-header",
  "hex": "123481800001000100000000"
}
```

#### Output Format

```json
{
  "id": 4660,
  "response": true,
  "truncated": false,
  "rcode": 0,
  "counts": {
    "question": 1,
    "answer": 1,
    "authority": 0,
    "additional": 0
  }
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Hex string must be exactly 24 characters.
2. **Extract 16-bit integers**: Parse slice ranges as base 16 integers.
3. **Compute bit flags**: Extract QR, TC, and RCODE masks.
4. **Emit output**: Print JSON structure to stdout.

### Acceptance Criteria

- ✅ Accurately decodes 16-bit field values.
- ✅ Resolves boolean flag bits correctly.
- ✅ Rejects corrupt or invalid header lengths.
