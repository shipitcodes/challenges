## DNS Name Compression (14-bit Pointers)

Domain names appear repeatedly inside DNS packets. To conserve bandwidth, DNS compresses names using pointer redirection.

### Mental Model: Compression Pointers (`0xC0`)

When reading a domain name starting at byte `offset`:

1. If the length byte has its two high bits set (`byte >= 0xC0`):
   - It is a **compression pointer** spanning **2 bytes**.
   - It points to the byte index containing the referenced name:
     `targetOffset = ((byte & 0x3F) << 8) | nextByte`
   - The parser follows `targetOffset` to read the labels.
   - The next item in the outer packet stream begins at `offset + 2`.
2. Otherwise:
   - Regular length-prefixed label. Read characters and proceed linearly.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "decode-name"`, `packetHex`, and byte `offset`. Return the fully reconstructed domain in `name` and the following byte index in `nextOffset`.

#### Input Format

```json
{
  "op": "decode-name",
  "packetHex": "03777777076578616d706c6503636f6d0000010001c00c",
  "offset": 21
}
```

#### Output Format

```json
{
  "name": "www.example.com",
  "nextOffset": 23
}
```

### Step-by-Step Implementation Guide

1. **Convert to byte buffer**: Parse `packetHex` into byte array.
2. **Traverse labels**:
   - First pointer encountered sets `nextOffset = cursor + 2`.
   - Follow pointer target offset to continue reading labels.
   - Assemble ASCII label strings.
3. **Join**: Combine labels with dots (`labels.join(".")`).
4. **Emit output**: Print JSON with `name` and `nextOffset`.

### Acceptance Criteria

- ✅ Resolves compression pointers accurately.
- ✅ Correctly advances `nextOffset` by 2 bytes past the pointer.
- ✅ Handles hybrid label/pointer sequences.
