## Minimal HTTP response

In this stage you will construct a complete HTTP/1.1 response from its core building blocks: status code, headers, and body. You will learn how an HTTP response travels across the network as raw text.

### Mental Model: Anatomy of an HTTP Response

An HTTP response is a structured text sequence divided into three parts separated by **CRLF** (`\r\n`):

```text
HTTP/1.1 <status> <reason>
        <-- Status line
<Header-Name>: <value>
           <-- Headers
Content-Length: <length_in_bytes>
 <-- Mandatory length

                                 <-- Mandatory empty line separator
<message_body>                       <-- Body (optional)
```

### Your Goal in this Stage

Your program must read a JSON object from **stdin** with the operation `"respond"` and print a compact JSON object to **stdout** containing the raw HTTP response string in the `"raw"` field.

#### Input Format

```json
{
  "op": "respond",
  "status": 200,
  "body": "hello",
  "headers": { "Content-Type": "text/plain" }
}
```

- `op`: Must be exactly `"respond"`.
- `status` (integer): The HTTP status code (e.g. 200, 404).
- `body` (string): The response body content.
- `headers` (object): Key-value pairs for additional HTTP headers.

#### Output Format

```json
{
  "raw": "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello"
}
```

### Step-by-Step Implementation Guide

1. **Read and validate input**: Parse JSON from stdin. If the JSON is invalid or if `op` is not `"respond"`, output a diagnostic message containing `error` to stderr and exit with status 1.
2. **Map the status code to its standard reason phrase**: If the status code is not supported, write an `error` to stderr and exit with status 1:
   - `200` -> `"OK"`
   - `201` -> `"Created"`
   - `204` -> `"No Content"`
   - `301` -> `"Moved Permanently"`
   - `302` -> `"Found"`
   - `400` -> `"Bad Request"`
   - `403` -> `"Forbidden"`
   - `404` -> `"Not Found"`
   - `405` -> `"Method Not Allowed"`
   - `500` -> `"Internal Server Error"`
   - `503` -> `"Service Unavailable"`
3. **Calculate `Content-Length` in bytes**: Measure the length of `body` in **UTF-8 bytes**. Note that multi-byte characters like accented letters or emojis take more than 1 byte (e.g. `¡Éxito!` has 7 characters but 9 bytes).
4. **Prepare headers**:
   - Include all key-value pairs from `headers`.
   - Add `Content-Length: <bytes>`.
   - If `headers` does not explicitly specify `Connection`, default to `Connection: close`.
5. **Assemble the raw response**:
   - Status line: `HTTP/1.1 <status> <reason>\r\n`
   - Headers: each on its own line ending with `\r\n`.
   - An extra empty line (`\r\n`) separating headers from the body.
   - The content of `body`.
6. **Print the final JSON**: Emit `{"raw": "<raw_response_string>"}` to stdout followed by a newline.

### Common Pitfalls to Avoid

- **Using `\n` instead of `\r\n`**: The HTTP protocol strictly requires CRLF carriage returns.
- **Counting characters instead of bytes**: Using character length on UTF-8 strings produces incorrect `Content-Length`.
- **Forgetting the trailing separator line**: There must always be a double CRLF (`\r\n\r\n`) between headers and body.

### Acceptance Criteria

- ✅ Status line uses HTTP/1.1 and the standard reason phrase.
- ✅ `Content-Length` matches the exact byte count of the body.
- ✅ Defaults to `Connection: close` when no connection header is given.
- ✅ Unknown status codes or invalid operations produce `error` on stderr and exit code 1.

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
