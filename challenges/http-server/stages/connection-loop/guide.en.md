## Connection framing

In a real TCP connection, network packets arrive in fragments (_chunks_). In this stage, you will build the framing buffer that accumulates incoming chunks until a complete HTTP request header is detected.

### Mental Model: Finding the Header Boundary

HTTP delimits the end of request headers using a 4-byte delimiter: two consecutive CRLFs (`\r\n\r\n`).
Your accumulator concatenates chunks as they arrive until this sequence is found:

```text
Chunk 1: "GET / HTTP/1.1\r\nHost: ex"
Chunk 2: "ample\r\n\r\n"  <-- \r\n\r\n detected!
```

Any bytes arriving after `\r\n\r\n` belong to the body or a pipelined request.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "frame"` and an array of string `chunks`. Concatenate the chunks and split them into the header `request` and any trailing `remaining` data.

#### Input Format

```json
{
  "op": "frame",
  "chunks": ["GET / HTTP/1.1\r\nHost: ex", "ample\r\n\r\n"]
}
```

#### Output Format

```json
{
  "request": "GET / HTTP/1.1\r\nHost: example\r\n\r\n",
  "remaining": ""
}
```

### Step-by-Step Implementation Guide

1. **Input validation**: Parse input JSON. If `chunks` is empty, not an array of strings, or `op` is not `"frame"`, emit `error` to stderr and exit with code 1.
2. **Accumulate chunks**: Concatenate strings in the exact order they appear.
3. **Locate boundary**:
   - Find the index of the first occurrence of `"\r\n\r\n"`.
   - The substring from index 0 up to and including the 4 bytes of `"\r\n\r\n"` is `request`.
   - Everything following that index is `remaining`.
4. **Check for incomplete headers**: If all chunks have been processed and `"\r\n\r\n"` was never found, the request is incomplete: write an `error` to stderr and exit with code 1.
5. **Output result**: Print the JSON object with `request` and `remaining` to stdout.

### Common Pitfalls to Avoid

- **Boundary split across chunks**: The 4-byte `\r\n\r\n` delimiter might be cut across chunk boundaries (e.g. `...\r\n\r` in chunk 1 and `\n` in chunk 2). Always search on the concatenated buffer.
- **Pipelined data**: When extra data follows `\r\n\r\n`, ensure it is correctly preserved in `remaining`.

### Acceptance Criteria

- ✅ Reconstructs full header block ending with `\r\n\r\n`.
- ✅ Accurately captures remaining stream data.
- ✅ Rejects incomplete chunks with stderr `error` and non-zero exit code.
