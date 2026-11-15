## Bodies and framing errors

You already join the header section even when it arrives in pieces. Some requests, such as a `POST`, also carry a **body** after the blank line. In this stage you read that body with the exact length the client announces, return it from an echo route, and reject lengths you cannot trust.

### Mental model: message framing

The body has no delimiter: it can contain any byte, `\r\n\r\n` included. The only thing that says where it ends is the [message length](https://www.rfc-editor.org/rfc/rfc9112#section-6.3 "RFC 9112, section 6.3: how the length of a request body is determined"). For a request, this project uses these rules:

1. If the request has `Transfer-Encoding` (for example `chunked`), the body uses an encoding this server does not implement: answer **501 Not Implemented**. Rejecting it is safer than guessing: ignoring it and reading something else would desynchronize the stream, which is the root of [request smuggling](https://www.rfc-editor.org/rfc/rfc9112#section-11.2 "RFC 9112: why a disagreement about message length is a security problem") attacks.
2. If there is no `Content-Length`, the body is 0 bytes long.
3. If there is exactly one `Content-Length` header and its value is only decimal digits (`0` to `9`, at least one), that is the length in bytes.
4. Anything else is **400 Bad Request**: two `Content-Length` headers (even if they agree), an empty value, a signed one (`-1`, `+5`), one with letters (`12abc`), or a list (`5, 5`).
5. If the length is greater than **1048576 bytes** (1 MiB), answer **413 Content Too Large** without reading the body. Watch out for huge numbers: `999999999999999999999999` does not fit in a 64-bit integer and must give 413, not overflow.

After the checks, read exactly that many bytes. Part of them may have arrived together with the headers (the bytes left over after `\r\n\r\n`) and the rest in later reads. If the client closes before completing the body, close without answering.

The new error responses have the same shape as the previous ones:

| Code | Reason              | Body                  |
| ---- | ------------------- | --------------------- |
| 413  | `Content Too Large` | `Content Too Large\n` |
| 501  | `Not Implemented`   | `Not Implemented\n`   |

The order of checks is: request line, headers, `Host`, `Transfer-Encoding` (501), `Content-Length` (400 or 413), reading the body and, last, routing. That way a badly framed request gets its error even if its path does not exist.

### The `POST /echo` route

`/echo` (exactly, without a trailing slash) returns the received body as the response body, with code 200:

- Response `Content-Type`: the value of the request's `Content-Type` header, as it arrived (already without surrounding whitespace). If the request has none, `application/octet-stream`.
- `Content-Length`: the length of the body.

The `/` and `/echo/…` routes stay as before. In this stage the tests only use `POST` with `/echo`; the next stage will decide which methods each route accepts.

### Example

```text
start
connect a
send a "POST /echo HTTP/1.1\r\nHost: localhost\r\nContent-Type: text/plain\r\nContent-Length: 13\r\nConnection: close\r\n\r\nhello, server"
recv a eof
```

```text
server start
a connect
a > POST /echo HTTP/1.1\r\n
a > Host: localhost\r\n
a > Content-Type: text/plain\r\n
a > Content-Length: 13\r\n
a > Connection: close\r\n
a > \r\n
a > hello, server
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain\r\n
a < Content-Length: 13\r\n
a < Connection: close\r\n
a < \r\n
a < hello, server
a eof
```

If the client sends `Content-Length: 5` followed by `helloEXTRA`, the body is `hello`: the extra bytes are not part of this request.

### Implementation hints

- Treat the body as bytes, never as text: it can contain `\x00`, `\xff`, or invalid UTF-8, and `Content-Length` counts bytes.
- Validate the `Content-Length` value as a string before converting it: first “only digits”, then “is it too long?”. Stripping leading zeros and comparing the number of digits avoids overflows.
- Reuse the connection buffer from the previous stage: whatever was left after `\r\n\r\n` is the start of the body. Keep reading until you have the full length and cut exactly there.
- Answer this stage's 400, 413, and 501 errors and close the connection without waiting for the body.

### How to test locally

```sh
curl -i -X POST -H 'Content-Type: text/plain' --data 'hello' http://127.0.0.1:8080/echo
curl -i -X POST --data-binary @main.c http://127.0.0.1:8080/echo
```

curl computes `Content-Length` for you. For the invalid cases (two lengths, `-1`, `chunked` without a body) use the tests' scenarios.

### When something fails

- **`a timeout` waiting for the echo**: you only read the body from the current read; keep reading until you have `Content-Length` bytes. Or, the other way around, you wait for the client to close instead of using the length.
- **The echo has extra bytes (`helloEXTRA`)**: you return everything you read instead of exactly `Content-Length` bytes.
- **The binary body comes back altered**: you converted it to text or cut it at the first `\x00`.
- **`-1` or `12abc` are accepted**: your numeric conversion is too permissive (`atoi`, `parseInt`, and similar functions accept prefixes or signs).
- **The huge number gives 400 or an empty echo**: it overflowed when converted; compare the length of the digit string before converting.
- **The next client gets no response after one that left in the middle of the body**: a 0-byte read while you wait for the body also means close that connection.

### Acceptance criteria

- `POST /echo` returns the body with the same `Content-Type`.
- Without `Content-Type`, the echo uses `application/octet-stream`.
- Waits for the whole body even when it arrives in several writes.
- A body containing `\r\n\r\n` is returned intact.
- A binary body (NUL, 0xFF) is returned byte for byte.
- A `POST` without `Content-Length` has an empty body.
- Reads exactly `Content-Length` bytes even when more arrive.
- Returns a 20000-byte body that needs several reads.
- A `Content-Length` with letters, a negative one, or a repeated one gets 400.
- A `Content-Length` of 1048577 bytes or of 24 digits gets 413.
- A request with `Transfer-Encoding` gets 501.
- Keeps serving after a client leaves in the middle of the body.
