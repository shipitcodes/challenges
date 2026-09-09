## Request body and errors

When an HTTP client uploads data (e.g. in POST or PUT), it supplies the `Content-Length` header to declare the exact byte length of the body payload. In this stage, you will split the body according to this boundary and handle incomplete or malformed payloads.

### Mental Model: Delimiting Body by Content-Length

The request body begins immediately after the double CRLF (`\r\n\r\n`).
`Content-Length: N` specifies that exactly `N` bytes comprise the body. Any extra bytes belong to the next pipelined message.

```text
POST / HTTP/1.1
Content-Length: 4

testNEXT
                                        ├──┤└─── "NEXT" (remaining)
                                      body: "test" (4 bytes)
```

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "split-body"` and a `raw` string. Parse `Content-Length`, extract `body`, and store extra data in `remaining`.

#### Input Format

```json
{
  "op": "split-body",
  "raw": "POST / HTTP/1.1\r\nContent-Length: 4\r\n\r\ntestNEXT"
}
```

#### Output Format

```json
{
  "body": "test",
  "remaining": "NEXT"
}
```

### Step-by-Step Implementation Guide

1. **Locate header boundary**:
   - Find `"\r\n\r\n"` in `raw`. If absent, write `error` to stderr and exit with code 1.
   - Split headers from the payload stream.
2. **Parse and validate `Content-Length`**:
   - Search headers for `Content-Length:` (case-insensitive).
   - Parse the integer value (`length`).
   - If missing, non-numeric, or negative, emit `error` on stderr and exit with code 1.
3. **Extract body**:
   - Check the length of the payload following `"\r\n\r\n"`.
   - If available bytes are strictly less than `length`, the body is truncated: write `error` to stderr and exit code 1.
   - The first `length` bytes become `body`.
   - Any remainder becomes `remaining`.
4. **Emit output**: Output the compact JSON object with `body` and `remaining`.

### Acceptance Criteria

- ✅ Reads exactly `Content-Length` bytes into `body`.
- ✅ Preserves extra bytes in `remaining`.
- ✅ Fails with exit code 1 and stderr `error` on truncated bodies or invalid `Content-Length`.
