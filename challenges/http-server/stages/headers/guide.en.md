## Headers

Normalize names without changing values, combine repeatable fields, and reject invalid lines. Keep behaviour accepted in earlier stages working.

### Observable contract

The harness receives HTTP request bytes inside JSON and returns either the parsed result or response bytes. This tests the protocol without opening ports.

```json
{
  "op": "parse-headers",
  "raw": "Host: example.test\r\nX-Tag: a\r\nX-Tag: b\r\n"
}
```

produces exactly:

```json
{ "headers": { "host": ["example.test"], "x-tag": ["a", "b"] } }
```

The compact JSON response ends with a newline. If the harness request is invalid, leave stdout empty, include `error` on stderr, and exit non-zero.

### Implementation

Keep framing, the HTTP parser, routing, and transport separate. Count bytes, not characters, for Content-Length; preserve CRLF where the protocol requires it and bound line, header, body, and time resources. Fixtures replace the socket, not HTTP logic.

Add manual cases for partial reads, repeated headers, incomplete bodies, and malicious targets. Never let one client's error contaminate another client's state.

### Acceptance criteria

- The representative case produces the exact output.
- Incomplete input fails without hanging.
- Results do not depend on language map ordering.
