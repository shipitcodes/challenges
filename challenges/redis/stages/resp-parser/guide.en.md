## RESP Protocol Parser (Redis Serialization Protocol)

Redis communicates with clients via a high-performance text protocol named RESP. In this stage, you will build the foundational parser capable of decoding simple strings, integers, bulk strings, and arrays.

### Mental Model: Data Types in RESP

Every RESP payload begins with a single control byte indicating its type, terminated by CRLF (`\r\n`):

- **Simple Strings (`+`)**: `+OK\r\n` -> Short status messages.
- **Integers (`:`)**: `:1000\r\n` -> Signed integers.
- **Bulk Strings (`$`)**: `$4\r\nhello\r\n` -> Declares length in bytes (`$4`), CRLF, contents (`hello`), and trailing CRLF. Null strings are `$-1\r\n`.
- **Arrays (`*`)**: `*2\r\n$4\r\nECHO\r\n$3\r\nhey\r\n` -> Declares element count (`*2`), followed by serialized elements.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "parse-resp"` and a `raw` string. Decode the RESP payload and report the parsed `value` alongside the number of `consumed` bytes/characters.

#### Input Format

```json
{
  "op": "parse-resp",
  "raw": "*2\r\n$4\r\nECHO\r\n$3\r\nhey\r\n"
}
```

#### Output Format

```json
{
  "value": ["ECHO", "hey"],
  "consumed": 23
}
```

### Step-by-Step Implementation Guide

1. **Validation**: Parse JSON from stdin. If `op` is not `"parse-resp"` or `raw` is missing, output `error` to stderr and exit with status 1.
2. **Inspect first byte**:
   - `+`: Read until first `\r\n`. Value is the intermediate string.
   - `:`: Read until first `\r\n`. Parse as integer.
   - `$`: Parse byte count. If `-1`, return `null`. If $ge 0$, read exactly that length and verify trailing CRLF.
   - `*`: Parse count. Recursively parse that many child RESP items.
3. **Count consumed bytes**: Track total characters/bytes processed from `raw` including all control bytes and delimiters.
4. **Error handling**: If syntax is malformed or truncated, write `error` to stderr and exit code 1.
5. **Emit output**: Print `{"value": ..., "consumed": ...}` to stdout.

### Acceptance Criteria

- ✅ Correctly parses simple strings, integers, bulk strings, and arrays.
- ✅ Maps `$-1\r\n` to `null`.
- ✅ Reports exact consumed byte count.
- ✅ Rejects corrupt inputs with exit code 1 and stderr `error`.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
