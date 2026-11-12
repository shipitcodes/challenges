## Keep-alive and timeouts

Your server already serves many clients at once, but it closes the connection after every response. Opening a new TCP connection for every file on a page takes time; that is why HTTP/1.1 connections are [persistent](https://www.rfc-editor.org/rfc/rfc9112#section-9.3 "RFC 9112, section 9.3: persistent connections and when to close them") by default. In this stage you serve several requests per connection, including those that arrive chained in a single write, and you close connections that go quiet.

### Mental model: one connection, a loop of requests

Each connection's function is now a loop: read a complete request (headers and body), answer, and, if the connection stays open, read again **starting from what was left in the buffer**. Bytes that arrive after a request's body are the start of the next one; a client may send two requests in a single write ([pipelining](https://www.rfc-editor.org/rfc/rfc9112#section-9.3.2 "RFC 9112: the server answers pipelined requests in the same order they arrived")) and expects both responses in order.

```mermaid
---
title: Life cycle of a persistent connection
---
stateDiagram-v2
  [*] --> Waiting
  Waiting --> Reading: a byte arrives
  Reading --> Reading: more bytes arrive (each pause under 1 s)
  Reading --> Responding: complete request
  Responding --> Waiting: the connection stays open
  Responding --> [*]: close after answering
  Waiting --> [*]: 1 s without bytes or the client closed
  Reading --> [*]: 1 s without bytes or the client closed
```

### When to close

After each response, close the connection if **any** of these conditions holds; otherwise keep waiting for the next request:

1. The request's `Connection` header contains the `close` token. `Connection` is a comma-separated, case-insensitive list: `Connection: Keep-Alive, CLOSE` contains `close`. If there are several `Connection` headers, they all count.
2. The request is HTTP/1.0 and its `Connection` does **not** contain `keep-alive`. HTTP/1.0 closes by default and only keeps the connection if the client asks for it.
3. The response is a framing or protocol error: **400, 413, 431, 501, or 505**. After those errors you can no longer trust where the next request starts.

The response's `Connection` header announces it:

| Situation                                | Header in the response   |
| ---------------------------------------- | ------------------------ |
| You will close after answering           | `Connection: close`      |
| Staying open and the request is HTTP/1.0 | `Connection: keep-alive` |
| Staying open and the request is HTTP/1.1 | none                     |

So a persistent response to HTTP/1.1 ends its headers right after `Content-Length`:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 5\r\n
\r\n
first
```

Earlier stages' tests keep passing: they always sent `Connection: close` or used HTTP/1.0, so your server still closes in those cases with the same header.

Errors that are not about framing (403, 404, 405, 415) do **not** close the connection. But if the rejected request carried a body, you must read and discard it before the next one: your body reading already happens before routing, so just do not skip it.

### The timeout

An idle persistent connection holds resources forever if nobody closes it. Apply a **1-second timeout**: every time you wait for bytes from a client, whether the next request or the rest of one that arrived halfway, and 1 s passes without any byte arriving, close the connection **without sending a response**. The clock restarts with every read that brings data: a client that sends its request in pieces with 300 ms pauses never reaches the limit, even if it takes longer than 1 s in total.

In the tests: a 300 ms pause between requests does not close the connection, the idle close arrives well before the client's 5 s, and a request sent 2 s after the last response finds the connection already closed.

### Example

Two requests chained in a single write; `recv a 82` waits for exactly the 82 bytes of the first response:

```text
start
connect a
send a "GET /echo/one HTTP/1.1\r\nHost: localhost\r\n\r\nGET /echo/two HTTP/1.1\r\nHost: localhost\r\n\r\n"
recv a 82
recv a 82
send a "GET /echo/three HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

```text
server start
a connect
a > GET /echo/one HTTP/1.1\r\n
a > Host: localhost\r\n
a > \r\n
a > GET /echo/two HTTP/1.1\r\n
a > Host: localhost\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 3\r\n
a < \r\n
a < one
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 3\r\n
a < \r\n
a < two
a > GET /echo/three HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 5\r\n
a < Connection: close\r\n
a < \r\n
a < three
a eof
```

### Implementation hints

- Keep the connection buffer between requests. After cutting off the headers and the body, what remains is the start of the next request; search for `\r\n\r\n` in that remainder again **before** reading more from the socket.
- For the timeout, use a socket read deadline (`settimeout`, `SetReadDeadline`, `set_read_timeout`, `SO_RCVTIMEO`, or `poll` with a time limit) of 1 s on every read. The deadline expiring means “close silently”.
- Decide whether to close from the request **and** the response code, in a single function; use it both to write the `Connection` header and to leave the loop.
- The 8192-byte header limit applies to each request, not to the whole connection.
- Thanks to the previous stage, an idle connection only blocks its own thread; the other clients keep being served.

### How to test locally

curl reuses the connection if you give it several URLs in the same command:

```sh
curl -v http://127.0.0.1:8080/echo/one http://127.0.0.1:8080/echo/two
```

In the `-v` output, look for “Re-using existing connection”. Your browser keeps connections open too: open `http://127.0.0.1:8080/files/` and watch your server's messages on stderr.

### When something fails

- **`a timeout` on the second request**: you close or stop reading after the first response, or you read from the socket again ignoring what was already in the buffer.
- **The first response carries `Connection: close`**: you still apply the rule from earlier stages; in HTTP/1.1 without `close` the connection stays open.
- **The second pipelined response is a 400**: the first request's body, or its `\r\n\r\n`, got mixed into the next one.
- **`a timeout` in “idle connection”**: there is no timeout, or it is longer than the client waits.
- **The 300 ms pause or the request in pieces closes the connection**: your timeout is too short, or it measures total time instead of the silence between reads.
- **The request sent 2 s later gets a response**: the timeout is longer than 1 s or does not apply between requests.
- **A 404 or a 405 closes the connection**: only 400, 413, 431, 501, and 505 close by themselves.

### Acceptance criteria

- In HTTP/1.1 the connection stays open: two requests and then `Connection: close`.
- `Connection` is a case-insensitive list: `keep-alive` keeps and `Keep-Alive, CLOSE` closes.
- Two requests in a single write get two responses in order.
- A `POST` with a body and a `GET` in the same write: the body ends where `Content-Length` says.
- HTTP/1.0 with `Connection: keep-alive` gets `Connection: keep-alive`; without it, the connection closes.
- After a 404 the connection keeps serving requests.
- The body of a request rejected with 405 is discarded and the next one works.
- A 400 closes the connection even if the client asked for keep-alive.
- Closes an idle keep-alive connection after the timeout (1 s).
- A 300 ms pause does not close the connection.
- A request sent 2 s later gets no response.
- Half a request followed by silence is closed without a response.
- A request that arrives in 5 pieces with 300 ms pauses (1.2 s in total) is served.
- An idle keep-alive connection does not prevent serving another client.
