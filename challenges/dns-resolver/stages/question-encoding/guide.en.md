## DNS Question Encoding (QNAME and QTYPE)

The DNS question section contains the queried domain name (e.g. `"www.example.com"`), the query type (`QTYPE`), and query class (`QCLASS`, typically Internet `IN = 1`).

### Mental Model: DNS Label Encoding (QNAME)

DNS represents domain names as length-prefixed labels terminated by a null byte:

- Each label starts with 1 byte indicating character count, followed by ASCII bytes.
- Terminated with `0x00`.
- Example `"www.example.com"`:
  - `"www"`: `03 77 77 77`
  - `"example"`: `07 65 78 61 6d 70 6c 65`
  - `"com"`: `03 63 6f 6d`
  - Terminator: `00`
- Appended with:
  - **QTYPE (2 bytes)**: `A` = `0x0001` (`"0001"`).
  - **QCLASS (2 bytes)**: `IN` = `0x0001` (`"0001"`).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "encode-question"`, domain `name`, and record `type`. Encode the full question block into lowercase hexadecimal.

#### Input Format

```json
{
  "op": "encode-question",
  "name": "www.example.com",
  "type": "A"
}
```

#### Output Format

```json
{
  "hex": "03777777076578616d706c6503636f6d0000010001"
}
```

### Step-by-Step Implementation Guide

1. **Encode labels**: Split domain by dots. Prepend 1-byte length to ASCII hex bytes. Terminate with `"00"`.
2. **Encode QTYPE**: Map `"A"` to `"0001"`, `"CNAME"` to `"0005"`, `"NS"` to `"0002"`.
3. **Encode QCLASS**: IN class is `"0001"`.
4. **Emit output**: Print JSON with `hex`.

### Acceptance Criteria

- ✅ Encodes length-prefixed labels ending in null byte.
- ✅ Appends big-endian QTYPE and QCLASS.
- ✅ Produces lowercase hex string.
