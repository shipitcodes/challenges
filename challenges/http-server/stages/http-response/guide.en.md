## Your first response

In this project you build a real HTTP/1.1 server: a program that listens on a TCP port, reads the bytes a client sends, and answers with bytes that curl or your browser understand. No frameworks and no HTTP library from your language: just sockets.

In this first stage the server does not look at what it is asked yet. It always answers the same thing, but it does so with the exact bytes of an HTTP response and survives several clients in a row.

### Where you start

The starter already has three pieces:

- your program (`main.py`, `main.go`, `src/main.rs`, or `main.c`), which for now only reads the `--port N` and `--directory DIR` options and exits with `error: implementa el servidor HTTP…`;
- the test harness in `harness/`, which you must not modify;
- `shipcode.yml`, with the `build` command (if your language compiles) and the `run` command that executes each test.

The tests do not write to your server's standard input or read its output. Each test gives the harness a **scenario**; the harness starts your server with `--port N --directory DIR` on a free port, connects as a client, sends bytes, and records what it receives. The starter README documents every scenario command and the transcript format. Because the starter does not listen yet, **every test fails on purpose** at first, with a message like this on stderr:

```text
error: implementa el servidor HTTP: escucha en 127.0.0.1:41234
error: el servidor terminó (código 1) antes de aceptar conexiones en 127.0.0.1:41234
```

(“implement the HTTP server: listen on …” and “the server exited with status 1 before accepting connections on …”.) `--directory` is not used yet: it is the folder you will serve in the static files stage. Accept it from now on because the harness always passes it.

### Mental model: one socket that listens, many that talk

A TCP server uses two kinds of socket. The **listening socket** is created once: you attach it to an address with [bind](ref:bind "Attaches the socket to a local IP address and port"), make it wait with [listen](ref:listen "Marks the socket as passive: the system accepts connections and queues them"), and ask it for each new connection with [accept](ref:accept "Takes the next connection from the queue and returns a new socket to talk to that client"). Each `accept` returns a different **connection socket**: you read the request from it, write the response, and close it. The listening socket stays open and you call `accept` again.

```mermaid
---
title: Server life cycle in stage 1
---
flowchart TD
  create["socket"] --> reuse["SO_REUSEADDR"]
  reuse --> bind["bind 127.0.0.1:N"]
  bind --> listen["listen"]
  listen --> accept["accept"]
  accept --> read["read until the blank line or the close"]
  read -->|"a request arrived"| write["write the response"]
  read -->|"the client closed without sending"| close["close the connection"]
  write --> close
  close --> accept
```

While you serve one client, the operating system already accepts and queues the next ones (the queue that `listen` configures). That is why a server that serves one client at a time works in this stage: the second client waits in the queue until you call `accept` again.

### What a request is, for now

[HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112 "RFC 9112: the syntax of HTTP/1.1 messages") is text with lines that end in CRLF (`\r\n`). A request without a body ends with an empty line, that is, with the four bytes `\r\n\r\n`:

```text
GET / HTTP/1.1\r\n
Host: localhost\r\n
Connection: close\r\n
\r\n
```

In this stage you do not need to understand those lines: read from the socket until you find `\r\n\r\n` or until the client closes. The tests in this stage send each request in a single write, so one read usually works, but TCP does not guarantee it; in the “Requests in pieces” stage they will arrive fragmented and your read loop will have to join them.

### This stage's contract

1. Listen on `127.0.0.1` and on the port from `--port`. Never use a fixed port: tests run in parallel.
2. Enable `SO_REUSEADDR` on the listening socket **before** `bind`. When a connection closes, the system keeps it around for a while in the TIME_WAIT state; without this option, restarting the server on the same port fails with “address already in use”. In Go (`net.Listen`) and Rust (`TcpListener::bind`) the standard library already enables it; in Python and C you do it yourself with [setsockopt](ref:reuseaddr "Changes a socket option; SO_REUSEADDR lets you reuse a port that has connections in TIME_WAIT").
3. Serve connections in an infinite loop. For each one, read until `\r\n\r\n` or until a read returns 0 bytes (the client closed).
4. If the client closed without sending a request, close the connection without answering and move on to the next one. The harness does exactly that at the beginning: it opens a connection to check that you are listening and closes it without sending anything.
5. If a request arrived, any request, answer exactly these bytes and close the connection:

```text
HTTP/1.1 200 OK\r\n
Content-Type: text/plain; charset=utf-8\r\n
Content-Length: 14\r\n
Connection: close\r\n
\r\n
Hello, world!\n
```

The first line is the **status line**: version, code, and reason phrase. Then come the headers, each with its CRLF, an empty line, and the **body**: `Hello, world!` followed by a newline, 14 bytes. `Content-Length` says how many body bytes follow; `Connection: close` announces that you will close the connection after the response. The project sends neither `Date` nor `Server`: that keeps transcripts deterministic (a production server should send `Date`, as [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#section-6.6.1 "HTTP semantics: a server with a clock must send Date") requires).

For now every request gets this response, whatever its method or path. The tests only use `GET /`, which will keep returning exactly this until the end of the project.

### What a test looks like

Scenario (`recv a eof` reads until your server closes the connection):

```text
start
connect a
send a "GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

Expected transcript:

```text
server start
a connect
a > GET / HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 14\r\n
a < Connection: close\r\n
a < \r\n
a < Hello, world!\n
a eof
```

`a >` lines are what the client sent and `a <` lines what it received; every real `\n` ends a transcript line. `a eof` means your server closed the connection. The restart test uses `stop` and `start`: the harness stops your server with SIGTERM and starts it again **on the same port**.

### Implementation hints

- Create the listening socket once, outside the loop. Only `accept`, the read, the write, and closing that connection go inside the loop.
- Keep what you read in a byte buffer and search for `\r\n\r\n` in the whole buffer, not just in the last fragment.
- A read that returns 0 bytes means the client closed its side. It is not an error: close and go back to `accept`.
- Write the whole response. A single write call may send fewer bytes than requested; use the variant that sends everything (`sendall`, `write_all`) or repeat until done. In Go, `conn.Write` already writes everything or returns an error.
- An error while serving a client (for example, it closes in the middle of your write) must not end the server: close that connection and continue.
- In C, the starter ignores `SIGPIPE`; that way writing to a socket that is already closed returns `EPIPE` instead of killing the process.

### How to test locally

Start your server and talk to it with curl:

```sh
curl -i http://127.0.0.1:8080/
```

To replay an exact test, save its scenario to a file and run the `run` command from `shipcode.yml` with that file on stdin (the README has the command for your language). Then use `shipcode test`; once it passes, `shipcode submit`.

### When something fails

- **`el servidor terminó (código 1) antes de aceptar conexiones`** (the server exited before accepting connections): your program exited before listening. Check stderr: whatever your server printed shows up there.
- **`el servidor no aceptó conexiones … en 10000 ms`** (the server did not accept connections within 10000 ms): you are listening on another address or port. Use `127.0.0.1` and the value of `--port`.
- **`a timeout` with no response**: your server is still waiting for bytes. Do you search for `\r\n\r\n` in everything you read? Do you answer when you find it?
- **`a timeout` after the response**: you did not close the connection, so the client never sees `eof`.
- **The second connection, or the one after a silent client, fails**: your server ended or got stuck after the first client; serve in a loop and handle the 0-byte read.
- **The restart test says “activa SO_REUSEADDR”** (enable SO_REUSEADDR): enable the option before `bind`.
- **One-byte differences**: `\n` instead of `\r\n`, one header too many, or a `Content-Length` that does not match the body.

### Acceptance criteria

- `GET /` gets exactly the response above and then your server closes the connection.
- Three consecutive clients get the same response without restarting the server.
- A client that connects and closes without sending anything does not prevent serving the next one.
- A second client that connected early waits its turn and gets its response.
- After `stop` and `start`, the server listens again on the same port (SO_REUSEADDR).
