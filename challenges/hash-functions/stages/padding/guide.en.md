## SHA-256 Message Padding

SHA-256 processes messages in fixed 64-byte (512-bit) blocks. The cryptographic standard (FIPS 180-4) specifies exact deterministic padding so any payload fills an integer number of blocks.

### Mental Model: The Padding Rule

For an input message of $L$ bytes:

1. **Append `0x80`**: A single `1` bit followed by seven `0` bits.
2. **Append zero bytes**: Pad with `0x00` bytes until the message length $equiv 56 pmod{64}$ (leaving 8 bytes at the block tail).
3. **Append 64-bit length**: The final 8 bytes (16 hex chars) encode the original length in **bits** ($L 	imes 8$) as a big-endian integer.
4. Total resulting length is always a multiple of 64 bytes (128 hex chars).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "pad"` and `hex` data. Output the fully padded string under `"hex"`.

#### Input Format

```json
{
  "op": "pad",
  "hex": "616263"
}
```

#### Output Format

```json
{
  "hex": "61626380000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000018"
}
```

### Step-by-Step Implementation Guide

1. **Calculate lengths**: `origByteLen = hex.length / 2`, `origBitLen = BigInt(origByteLen * 8)`.
2. **Append `0x80`**: Append `"80"` to hex string.
3. **Calculate zero padding**: Pad with `"00"` until byte length $equiv 56 pmod{64}$.
4. **Append 64-bit big-endian bit length**: `origBitLen.toString(16).padStart(16, "0")`.
5. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Appends `0x80` sentinel.
- ✅ Aligns to 56 bytes mod 64.
- ✅ Appends 64-bit big-endian original bit length.
