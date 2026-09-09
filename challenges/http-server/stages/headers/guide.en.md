## HTTP headers

Headers supply critical metadata about an HTTP request: content types, authorization tokens, cookies, and body size. In this stage, you will implement an HTTP header parser following RFC normalization rules.

### Mental Model: Normalization and Multi-value Headers

Each header line follows the syntax `Header-Name: Value\r\n`.
The HTTP specification defines key rules:

1. **Case-insensitivity**: `Host`, `HOST`, and `host` identify the same header. Standard parsers normalize keys to **lowercase**.
2. **Repeatable headers**: If a header appears multiple times (such as `Set-Cookie` or `X-Tag`), all values are collected in an ordered **array**.
3. **Strict syntax**: Whitespace is strictly forbidden before the colon (`Header : value` is malformed).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "parse-headers"` and a `raw` string of header lines. Return a map where every key is lowercased and maps to an array of trimmed string values.

#### Input Format

```json
{
  "op": "parse-headers",
  "raw": "Host: example.test\r\nX-Tag: a\r\nX-Tag: b\r\n"
}
```

#### Output Format

```json
{
  "headers": {
    "host": ["example.test"],
    "x-tag": ["a", "b"]
  }
}
```

### Step-by-Step Implementation Guide

1. **Empty case check**: If `raw` is an empty string `""`, immediately output `{"headers": {}}`.
2. **Split lines**: Split `raw` by `"\r\n"`, filtering out any empty trailing fragment.
3. **Parse each header line**:
   - Locate the first colon `:`. If missing, write `error` to stderr and exit with code 1.
   - Header name (before `:`):
     - Must not have trailing whitespace before the colon.
     - Must not be empty.
     - Convert to lowercase: `name.toLowerCase()`.
   - Header value (after `:`):
     - Strip leading and trailing whitespace (`trim()`).
   - Group values into arrays under their lowercased key.
4. **Emit output**: Print the JSON object with `headers` to stdout.

### Acceptance Criteria

- ✅ Normalizes all header keys to lowercase.
- ✅ Trims header values.
- ✅ Collects multiple values for duplicate keys in arrival order.
- ✅ Rejects malformed headers with exit code 1 and stderr `error`.
