## Headers

You already split off the request line and choose between `/`, `/echo/`, and a 404. Now you will parse the rest of the header section: every `Name: value` line up to the empty line. In the next stages, headers are what tell you how long the body is, what kind of content arrives, and whether the client wants to keep the connection open.

### Mental model: an ordered list of pairs

After the request line come zero or more [header fields](https://www.rfc-editor.org/rfc/rfc9112#section-5 "RFC 9112, section 5: name, colon, optional whitespace, value"), one per line:

```text
Host: localhost\r\n
User-Agent: shipcode-test/1.0\r\n
Accept: */*\r\n
Connection: close\r\n
\r\n
```

Store them as an **ordered list** of `(name, value)` pairs, not as a dictionary: a name can repeat and the order matters. This project's rules:

- The **name** runs from the start of the line to the first colon. It must be a token (the same letters, digits, and symbols as the method) and cannot be empty. There is no whitespace between the name and the colon.
- Names are case-insensitive: `Host`, `HOST`, and `host` are the same field. Normalize them to lowercase.
- The **value** is everything after the first colon, without the leading and trailing spaces and tabs. It can be empty and can contain more colons. Keep its case.
- A line that starts with a space or a tab is [obsolete line folding](https://www.rfc-editor.org/rfc/rfc9112#section-5.2 "obs-fold: a continuation line that servers must reject or replace") and is rejected.
- An **HTTP/1.1** request must have exactly one `Host` header. In HTTP/1.0 it is optional, but it can never appear twice.

Any violation produces **400 Bad Request** (the same `Bad Request\n` body as in the previous stage), whatever the path.

### The `/headers` route

So you can see your parsing, add a route: `GET /headers` answers 200 with a text body that lists every received header, in order, as `lowercase-name: value` plus a `\n`:

```text
host: localhost\n
user-agent: shipcode-test/1.0\n
accept: */*\n
connection: close\n
```

If a header appears twice, it appears twice in the list. A header with an empty value is written with the space after the colon (`x-empty: \n`). A request without headers (possible in HTTP/1.0) produces an empty body. The type is still `text/plain; charset=utf-8` and the response keeps every rule from earlier stages.

### Example

```text
start
connect a
send a "GET /headers HTTP/1.1\r\nHOST: localhost\r\nX-Request-ID: AbC-123\r\nconnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > GET /headers HTTP/1.1\r\n
a > HOST: localhost\r\n
a > X-Request-ID: AbC-123\r\n
a > connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 56\r\n
a < Connection: close\r\n
a < \r\n
a < host: localhost\n
a < x-request-id: AbC-123\n
a < connection: close\n
a eof
```

`HOST` counts as the `Host` header, and the value `AbC-123` keeps its case.

### Order of checks

1. Request line (400 or 505, as in the previous stage).
2. Each header line, top to bottom (400 at the first invalid one).
3. `Host`: missing in HTTP/1.1 or present more than once (400).
4. Routing.

### Implementation hints

- Find the colon with “first occurrence”, not with a split that cuts at every colon: `X-Time: 12:30:45` has a single name and the value `12:30:45`.
- Trim only spaces (0x20) and tabs (0x09) from the value; do not use a function that removes other characters too.
- Validate the name character by character with the same token function you used for the method. A space before the colon stays inside the name and invalidates it.
- A small data type for the request (method, target, version, header list) and a “find header by lowercase name” function will save you work in the next stages.

### How to test locally

```sh
curl -i http://127.0.0.1:8080/headers
curl -i -H 'X-Mine:   with spaces  ' http://127.0.0.1:8080/headers
```

curl adds its own headers (`User-Agent`, `Accept`) and does not send `Connection: close`; in this stage your server closes the connection anyway.

### When something fails

- **Headers come out in another order**: you are using a dictionary or map. Use a list.
- **A repeated header appears only once**: same cause; do not merge or replace values.
- **`x-padded: spaced  out` loses its inner double space**: only the ends of the value are trimmed.
- **Folding does not give 400**: check the first byte of each line before looking for the colon.
- **An HTTP/1.0 request without `Host` gets 400**: the `Host` requirement only applies to HTTP/1.1.

### Acceptance criteria

- `GET /headers` lists each header as `name: value` in arrival order.
- Names are normalized to lowercase and values keep their case.
- Spaces and tabs around the value are trimmed.
- A repeated header appears every time, in the order received.
- Only the first colon separates name and value.
- A header with an empty value is valid.
- In HTTP/1.0 the `Host` header is optional.
- An HTTP/1.1 request without `Host`, with two `Host` headers, with a line without a colon, with whitespace before the colon, or with a folded line gets 400.
