## Request line

You already have a server that accepts clients one after another and always answers «Hello, world!». Now you will read the first line of each request to decide what to answer: two routes that work, a 404 for everything else, and well-formed errors when the line is not valid HTTP.

### Mental model: three tokens and two spaces

The [request line](https://www.rfc-editor.org/rfc/rfc9112#section-3 "RFC 9112, section 3: method, target, and version separated by a space") is the first line of the message, before the first `\r\n`:

```text
GET /echo/shipcode HTTP/1.1\r\n
```

It has exactly three parts separated by **one** space:

| Part    | Example          | Rule in this project                                                  |
| ------- | ---------------- | --------------------------------------------------------------------- |
| method  | `GET`            | One or more token characters (see below). Case-sensitive.             |
| target  | `/echo/shipcode` | Starts with `/` and contains only visible ASCII (bytes 0x21 to 0x7E). |
| version | `HTTP/1.1`       | `HTTP/` + digit + `.` + digit, in uppercase.                          |

[Token](https://www.rfc-editor.org/rfc/rfc9110#section-5.6.2 "RFC 9110, section 5.6.2: the characters allowed in methods and header names") characters are ASCII letters, digits, and these symbols: ``!#$%&'*+-.^_`|~``. A space, `@`, `(`, or `:` are not.

If the line breaks these rules, answer **400 Bad Request**. If the version is well formed but its major number is not 1 (for example `HTTP/2.0`), answer **505 HTTP Version Not Supported**. With major 1 you accept any minor: `HTTP/1.0` is treated as 1.0 and `HTTP/1.1` (or a hypothetical `HTTP/1.2`) as 1.1. Your response always says `HTTP/1.1`, even for an HTTP/1.0 request: the server announces its own version.

### This stage's routes

Find the route by comparing the target byte for byte:

| Target          | Response                                                          |
| --------------- | ----------------------------------------------------------------- |
| `/`             | 200 with `Hello, world!\n`, just like in stage 1.                 |
| `/echo/` + text | 200 with the text, as is, as the body. Slashes in the text count. |
| anything else   | 404 Not Found.                                                    |

The method does not matter yet (the tests use `GET`); the routing stage will add per-method rules. Do not interpret `%` or `?` in the echo text yet either: they arrive in that same stage and the current tests do not use them.

Every response still uses `Content-Type: text/plain; charset=utf-8`, `Content-Length`, and `Connection: close`, in that order, and you close the connection after answering:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 8\r\n
Connection: close\r\n
\r\n
shipcode
```

### Error responses

Each error carries its reason phrase followed by `\n` as the body, with the same headers as any other response. For example, a 404:

```text
HTTP/1.1 404 Not Found\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 10\r\n
Connection: close\r\n
\r\n
Not Found\n
```

| Code | Reason                       | Body                           | When                                           |
| ---- | ---------------------------- | ------------------------------ | ---------------------------------------------- |
| 400  | `Bad Request`                | `Bad Request\n` (12 bytes)     | The request line is malformed.                 |
| 404  | `Not Found`                  | `Not Found\n` (10 bytes)       | No route matches.                              |
| 505  | `HTTP Version Not Supported` | `HTTP Version Not Supported\n` | Well-formed version with a major other than 1. |

These reasons and bodies stay the same for the whole project; later stages add more codes with the same shape.

### Example

```text
start
connect a
send a "GET  /echo/x HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

The two spaces give the line an empty token, so the response is a 400:

```text
server start
a connect
a > GET  /echo/x HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 400 Bad Request\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 12\r\n
a < Connection: close\r\n
a < \r\n
a < Bad Request\n
a eof
```

### Implementation hints

- Split the header section into lines on `\r\n`; the first one is the request line. You will use the rest in the next stage.
- Split the line on the space character and require exactly three non-empty parts. That rejects two consecutive spaces, a trailing space, and a line without a version all at once.
- Validate each part separately and in order: method, target, version. Tell the 400 (malformed version) from the 505 (well-formed version, unsupported major).
- Build responses with a single function that takes the code, the type, and the body, and computes `Content-Length` from the body's length in **bytes**. You will reuse it in every stage.
- For `/echo/`, check the whole prefix including the slash: `/echoes/x` is not an echo route.

### How to test locally

```sh
curl -i http://127.0.0.1:8080/echo/hello
curl -i http://127.0.0.1:8080/nothing
curl -i --http1.0 http://127.0.0.1:8080/echo/old
```

curl always sends well-formed requests; to try the 400s, run the test's scenario with the `run` command from the README.

### When something fails

- **A 400 where you expected 200**: you probably compare the version with leftover spaces or `\r`. The version is what lies between the second space and the `\r\n`.
- **A 200 where you expected 400 for two spaces**: your split collapses repeated spaces (like `split()` with no argument in Python or `strings.Fields` in Go). Split on a single space and reject empty parts.
- **Shifted `Content-Length`**: you computed it in characters instead of bytes, or the error body is missing its final `\n`.
- **No response to HTTP/1.0**: do not require headers in this stage; an HTTP/1.0 request may end right after the request line.

### Acceptance criteria

- `GET /echo/shipcode` returns `shipcode` as plain text.
- Everything after `/echo/`, slashes included, is the text.
- An unknown path gets 404 Not Found.
- `/echoes/x` does not match the `/echo/` prefix and gets 404.
- An HTTP/1.0 request without `Host` gets an HTTP/1.1 response and the close.
- A line without a version, with two consecutive spaces, with a target that does not start with `/`, with a method that has forbidden characters, or with a malformed version (`http/1.1`) gets 400.
- `HTTP/2.0` gets 505.
