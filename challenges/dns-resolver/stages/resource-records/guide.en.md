## Resource Records (Type A RDATA)

In DNS replies, `A` records hold IPv4 addresses packed into 4 raw bytes. In this stage, you will decode these bytes into standard dotted-decimal notation.

### Mental Model: Four IPv4 Octets

The 4 bytes correspond to IPv4 octets:
`"5db8d822"` ->

- Octet 1: `0x5d` = 93
- Octet 2: `0xb8` = 184
- Octet 3: `0xd8` = 216
- Octet 4: `0x22` = 34
  Result: `"93.184.216.34"`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "decode-a-rdata"` and an 8-character (4-byte) `hex` string. Output the dotted-decimal `address`.

#### Input Format

```json
{
  "op": "decode-a-rdata",
  "hex": "5db8d822"
}
```

#### Output Format

```json
{
  "address": "93.184.216.34"
}
```

### Step-by-Step Implementation Guide

1. **Validate length**: `hex` must be 8 characters.
2. **Extract octets**: Parse four 2-character hex slices into integers.
3. **Join with dots**: Form `o1.o2.o3.o4`.
4. **Emit output**: Print JSON with `address`.

### Acceptance Criteria

- ✅ Converts 4 bytes into valid dotted-decimal IPv4 string.
- ✅ Fails on invalid lengths.
