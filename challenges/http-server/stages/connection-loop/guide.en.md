## Requests in pieces

Your server already understands the request line and headers, but until now every test sent the whole request in a single write. TCP does not promise that. In this stage requests arrive split across several writes, sometimes one byte at a time, and your server has to join the pieces before interpreting them, cap what it accumulates, and stay alive when a client leaves halfway.

### Mental model: TCP is a stream, not a sequence of messages

TCP delivers an ordered **stream of bytes** with no boundaries. If the client writes `GET /echo/frag` and, 100 ms later, `mented HTTP/1.1\r\n…`, your first read may return just `GET /echo/frag`, or just `GE`, or both writes together. Each read returns “whatever has arrived”, between 1 byte and the size of your buffer. The only reliable boundary is the protocol's own: the header section ends at the first occurrence of `\r\n\r\n`.

```mermaid
---
title: Accumulate reads until the end of the headers
---
flowchart TD
  read["read from the socket"] --> zero{"0 bytes?"}
  zero -->|"yes"| bye["the client closed: close without answering"]
  zero -->|"no"| append["append to the connection buffer"]
  append --> found{"\r\n\r\n in the buffer?"}
  found -->|"yes, within the first 8192 bytes"| parse["parse the request"]
  found -->|"yes, but beyond 8192"| big["431 and close"]
  found -->|"no"| limit{"buffer of 8192 bytes or more?"}
  limit -->|"yes"| big
  limit -->|"no"| read
```

### This stage's contract

1. Each connection has its own buffer. Read and append to the buffer until it contains `\r\n\r\n`; search for the delimiter in the **whole** buffer, because it can be split between two reads (`…\r\n\r` in one and `\n` in the next).
2. The **header section** is the bytes from the start of the request through that `\r\n\r\n`, inclusive. It can be at most **8192 bytes** long. If it is longer, or if you have accumulated 8192 bytes without finding the end, answer **431 Request Header Fields Too Large** and close without waiting for more data:

```text
HTTP/1.1 431 Request Header Fields Too Large\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 32\r\n
Connection: close\r\n
\r\n
Request Header Fields Too Large\n
```

3. If the client closes the connection (a read returns 0 bytes) before completing the section, close it too without answering and keep serving the other clients. It is not a server error.
4. Once the section is complete, everything else stays the same: request line, headers, routes, and errors.

A section of exactly 8192 bytes, counting the final `\r\n\r\n`, is accepted; one of 8193 gets 431. The limit protects your memory: without it, a client that never sends the blank line would make the buffer grow forever.

### Example

The scenario sends the request line in two pieces with a pause:

```text
start
connect a
send a "GET /echo/frag"
sleep 100
send a "mented HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Each write shows up in the transcript with its own `a >` lines; the response can only be right if you waited for the second piece:

```text
server start
a connect
a > GET /echo/frag
a > mented HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 10\r\n
a < Connection: close\r\n
a < \r\n
a < fragmented
a eof
```

The limit tests use the scenario language's repetition to avoid writing thousands of bytes: `"p"*8115` is 8115 letters `p`.

### Implementation hints

- Separate “read a complete request” from “interpret a request”. The first function returns the header section (or “the client closed”, or “too large”); the second is the one you already have.
- Read with a fixed-size buffer (for example 4096 bytes) and append what you read to a growing per-connection buffer. Do not assume a read fills the read buffer.
- Check the limit after every read. With a 4096-byte read buffer, an 8192-byte section needs at least two reads.
- Bytes that arrive after `\r\n\r\n` are not part of the headers. For now you can ignore them (you close the connection when you answer), but do not mix them into the section: in the next stages they will be the body and then the next request.
- The 431 is sent and the connection closed even if there are client bytes left unread.

### How to test locally

With curl you cannot split a request at will, so use the harness: copy a test's scenario to a file and run it with the `run` command from the README. Also try changing the pauses (`sleep`) to check that your server does not depend on the client's pace.

### When something fails

- **`a timeout` in “the blank line arrives split”**: you only search for `\r\n\r\n` in the last read. Search the accumulated buffer.
- **`fragmented` comes out as `frag`, or you get a 400**: you interpret the request after the first read instead of waiting for the end of the headers.
- **Headers are missing from `/headers`**: same cause, or you drop bytes when joining the pieces.
- **`a timeout` in “endless headers”**: you do not check the limit while the delimiter has not been found yet.
- **431 for a section of exactly 8192 bytes**: your comparison is off by one; the limit includes the `\r\n\r\n` and 8192 is allowed.
- **The next client gets no response after one that left halfway**: your server ended or kept reading; a 0-byte read means close that connection and go back to `accept`.

### Acceptance criteria

- Joins a request line that arrives split across two writes.
- Waits for every header even when they arrive split across several writes.
- Detects the blank line even when `\r\n\r\n` is split between two writes.
- Serves a request whose first line arrives one byte at a time.
- Accepts a header section of exactly 8192 bytes.
- Rejects an 8193-byte header section with 431.
- Answers 431 without waiting for more when 20000 bytes arrive without a blank line.
- Keeps serving after a client leaves in the middle of a request.
