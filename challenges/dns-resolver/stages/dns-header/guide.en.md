## DNS Header Encoding

DNS carries its messages in a compact binary format. Every DNS packet begins with a fixed 12-byte header identifying the transaction and setting control flags.

### Mental Model: The 12-Byte Header

The header contains six 16-bit fields (2 bytes each in big-endian network byte order):

```text
Byte: 0  1   2  3   4  5   6  7   8  9  10 11
    ┌─────┬───────┬──────┬──────┬──────┬──────┐
    │ ID  │ Flags │ QD   │ AN   │ NS   │ AR   │
    └─────┴───────┴──────┴──────┴──────┴──────┘
```

- **ID (2 bytes)**: Transaction identifier correlating queries and replies.
- **Flags (2 bytes)**: Control flags (query vs reply, recursion, opcodes).
- **QDCOUNT (2 bytes)**: Number of questions.
- **ANCOUNT (2 bytes)**: Number of answer resource records.
- **NSCOUNT (2 bytes)**: Number of authority records.
- **ARCOUNT (2 bytes)**: Number of additional records.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "encode-header"` and numeric header fields. Encode the 12 bytes into a 24-character lowercase hexadecimal string under `"hex"`.

#### Input Format

```json
{
  "op": "encode-header",
  "id": 4660,
  "flags": 256,
  "qd": 1,
  "an": 0,
  "ns": 0,
  "ar": 0
}
```

#### Output Format

```json
{
  "hex": "123401000001000000000000"
}
```

### Step-by-Step Implementation Guide

1. **Validation**: Ensure `op === "encode-header"` and fields are non-negative integers.
2. **Convert to 2-byte big-endian hex**:
   - Zero-pad each field to 4 hex digits:
     - `id` 4660 -> `"1234"`
     - `flags` 256 -> `"0100"`
     - `qd` 1 -> `"0001"`
     - `an` 0 -> `"0000"`
     - `ns` 0 -> `"0000"`
     - `ar` 0 -> `"0000"`
3. **Concatenate**: Join into an exact 24-character lowercase hex string.
4. **Emit output**: Print JSON with `hex` to stdout.

### Acceptance Criteria

- ✅ Produces 12 bytes (24 hex characters).
- ✅ Correct big-endian byte ordering.
- ✅ Rejects corrupt inputs with exit code 1 and stderr `error`.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
