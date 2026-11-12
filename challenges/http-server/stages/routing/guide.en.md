## Method-aware routing

Your server already frames requests with headers and a body, and it has four routes: `/`, `/echo/…`, `/headers`, and `POST /echo`. Until now you ignored the method. In this stage you turn those routes into a table with allowed methods, tell “does not exist” from “exists, but not with that method”, answer `HEAD`, and separate the path from the query and from `%XX` encoding.

### Mental model: find the route, then the method

The target is split at the first `?`: what comes before is the **path** and what comes after, the **query**, which this server ignores. With the path, you walk the table in order:

| Route           | Matches            | Methods     |
| --------------- | ------------------ | ----------- |
| `/`             | exactly `/`        | `GET, HEAD` |
| `/echo`         | exactly `/echo`    | `POST`      |
| `/echo/` + text | prefix `/echo/`    | `GET, HEAD` |
| `/headers`      | exactly `/headers` | `GET, HEAD` |

(The next stages will add `/files/…`, `/api/notes`, and `/api/notes/…` to this table.)

- If no route matches: **404 Not Found**, whatever the method. A `BREW /coffee` gets 404.
- If a route matches but the method is not in its list: **[405 Method Not Allowed](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.6 "RFC 9110: a 405 must include Allow with the methods the route does accept")** with the `Allow` header, which lists that route's methods exactly as in the table (for example `Allow: GET, HEAD`).
- Exact routes do not accept a trailing slash: `/headers/` is 404.

The 405 response carries `Allow` after `Content-Length` and before `Connection`:

```text
HTTP/1.1 405 Method Not Allowed\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 19\r\n
Allow: GET, HEAD\r\n
Connection: close\r\n
\r\n
Method Not Allowed\n
```

### HEAD

[HEAD](https://www.rfc-editor.org/rfc/rfc9110#section-9.3.2 "RFC 9110: HEAD is identical to GET except that the server does not send the body") asks for “the same as GET, without the body”. Compute the response as if it were `GET` and send the status line and the headers, including the `Content-Length` of the body you do **not** send. The rule applies to every response to `HEAD`, errors included: `HEAD /missing` gets the 404 headers with `Content-Length: 10` and nothing else. The only exception is an invalid request line: there you do not know the method, and the 400 carries its body.

### Decoding `%XX`

In a URL, a byte that cannot appear as is is written as `%` followed by two hexadecimal digits ([percent-encoding](https://www.rfc-editor.org/rfc/rfc3986#section-2.1 "RFC 3986: a % and two hexadecimal digits represent one byte")). The `/echo/…` text is now decoded:

- `%20` is a space, `%21` is `!`, `%2F` (or `%2f`) is `/`. Uppercase and lowercase digits are equivalent.
- It decodes to **bytes**: `caf%C3%A9` is the bytes `c a f 0xC3 0xA9`, which form `café` in UTF-8. Do not convert them to another encoding.
- `+` stays `+`: turning `+` into a space only exists in forms, not in paths.
- A `%` that is not followed by two hexadecimal digits (`%zz`, or `%4` at the end) is **400 Bad Request**.

Routes are compared before decoding, with the bytes as they arrived. Decoding is each route handler's job.

### Example

```text
start
connect a
send a "HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > HEAD / HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 14\r\n
a < Connection: close\r\n
a < \r\n
a eof
```

### Implementation hints

- Represent the table as data: a list of entries with the kind of match (exact or prefix), the pattern, the methods, and the function that builds the response. Adding a route in the next stages becomes adding a row.
- For HEAD, do not duplicate handlers: build the GET response and decide when **writing** it whether to send the body.
- Write a decoding function that returns bytes or “invalid”. You will need it again for file names.
- The order of checks from earlier stages does not change: framing errors (400, 413, 431, 501, 505) are answered before routing.

### How to test locally

```sh
curl -I http://127.0.0.1:8080/
curl -i -X DELETE http://127.0.0.1:8080/
curl -i 'http://127.0.0.1:8080/echo/hello%20world?x=1'
```

`curl -I` sends `HEAD`. Your browser works too: open `http://127.0.0.1:8080/echo/caf%C3%A9`.

### When something fails

- **405 where you expected 404**: you check the method before knowing whether the route exists.
- **`Allow` is missing or in another order**: copy the list from the table as is, separated by comma and space.
- **HEAD hangs (`a timeout`) or carries a body**: you sent the body, or computed `Content-Length: 0`. The `Content-Length` is that of the omitted body.
- **`hi?lang=es` in the echo**: you did not split off the query before routing.
- **`caf\xc3\xa9` comes out different**: you converted the decoded bytes to text with another encoding.
- **`a+b` comes out as `a b`**: you used a form-decoding function.

### Acceptance criteria

- `HEAD /` returns the headers of `GET /` without a body.
- `HEAD` on an unknown path returns the 404 headers without a body.
- `DELETE /` gets 405 with `Allow: GET, HEAD`; `GET /echo` gets 405 with `Allow: POST`; `POST /headers` gets 405 with `Allow: GET, HEAD`.
- An unusual method on an unknown path gets 404, not 405.
- The query (`?…`) is not part of the route.
- Decodes `%20` and `%21`, UTF-8 sequences in uppercase and lowercase, and `%2F` as `/`; `+` stays `+`.
- A `%` without two hexadecimal digits gives 400.
- `/headers/` (with a trailing slash) gets 404.
- `GET /echo/` returns 200 with an empty body.
