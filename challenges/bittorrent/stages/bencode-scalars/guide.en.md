## Bencode Decoding: Scalars (Integers and Strings)

BitTorrent uses the **Bencode** serialization format to encode torrent metadata and protocol messages. In this stage, you will parse the two fundamental scalar types: integers and byte strings.

### Mental Model: Bencode Scalar Syntax

- **Integers (`i<number>e`)**: Starts with `i`, followed by base-10 digits (with optional negative sign), terminated by `e`.
  - Example: `"i-42e"` -> `-42`
- **Byte Strings (`<length>:<content>`)**: Starts with the length in base 10, a colon `:`, and exactly that many characters/bytes.
  - Example: `"4:spam"` -> `"spam"`

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "bdecode"` and `data`. Decode the scalar value and report the count of `consumed` characters.

#### Input Format

```json
{
  "op": "bdecode",
  "data": "i-42e"
}
```

#### Output Format

```json
{
  "value": -42,
  "consumed": 5
}
```

### Step-by-Step Implementation Guide

1. **Input validation**: Ensure `op === "bdecode"` and `data` is present.
2. **Integer parsing (`'i'`)**:
   - Find closing `'e'`. Parse intermediate string as integer.
   - Compute `consumed` length.
3. **String parsing (`0-9`)**:
   - Read length before `:`.
   - Slice exactly that number of following characters.
   - Fail if string is truncated.
4. **Emit output**: Print JSON with `value` and `consumed`.

### Acceptance Criteria

- ✅ Parses positive and negative integers.
- ✅ Parses length-prefixed strings.
- ✅ Emits accurate consumed character count.
