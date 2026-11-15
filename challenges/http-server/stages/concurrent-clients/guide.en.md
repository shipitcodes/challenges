## Concurrent clients

Your server already meets this project's whole HTTP contract, but it serves one client at a time: while it waits for one client's bytes, the others wait in the `listen` queue. A single slow client, or one that connects and says nothing, is enough to freeze the whole server. In this stage you make each connection progress on its own.

### Mental model: the blocking happens in the read

In your current loop, `accept` returns connection A and you stay reading from A. If A sends half a request and goes quiet, the read does not return and you never reach the next `accept`, even though B is already connected with its complete request. To serve B while A is idle, each connection needs its own thread of execution, or a mechanism that tells you which connection has data.

```mermaid
---
title: A slow client with a sequential server and with a concurrent one
---
sequenceDiagram
  participant A as Client A (slow)
  participant S as Server
  participant B as Client B
  A->>S: GET /echo/a HTTP/1.1 (halfway)
  B->>S: GET /echo/b (complete)
  Note over S: sequential: keeps waiting for A and B gets nothing
  S-->>B: concurrent: 200 b
  A->>S: rest of the request
  S-->>A: 200 a
```

There are three common models; the tests accept any of them:

| Model                 | Idea                                                                                                                                                            | Keep in mind                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Thread per connection | After `accept`, you start a thread (or goroutine) that serves that connection from start to end.                                                                | The simplest. Each idle connection holds a thread.                 |
| Thread pool           | A fixed number of threads take connections from a queue.                                                                                                        | Bounds resources, but N idle connections block a pool of N.        |
| Non-blocking I/O      | A single thread uses [poll](ref:poll "Waits until one of several sockets is ready to read or write") (or `select`, `epoll`) and a state machine per connection. | Scales better, but your incremental reading must be able to pause. |

In Go, one goroutine per connection is idiomatic and cheap. In Python, Rust, and C, a thread per connection is the most direct option ([threads](ref:threads "Creates threads of execution that run at the same time inside one process")).

### This stage's contract

1. A connected client that sends nothing, or that sent an incomplete request or body, does not prevent serving the others.
2. The server holds at least **16 open connections at once**, each with its request halfway, and answers each one as soon as it completes, in any order. If you use a pool, give it at least 16 threads.
3. Each connection has its own state: its buffer, its request, and its response. Two clients that alternate fragments each get the response to **their own** request.
4. Shared state (the API notes) is a single one for the whole server: a note created from one connection is visible from any other, including the ones that were already connected. Protect the accesses with a [mutex](ref:mutex "A lock that guarantees only one thread at a time runs a section of code") so that two simultaneous `POST`s never get the same id.

Responses do not change: everything you learned in earlier stages stays the same, and for now every response still closes its connection.

### Example

A connects and stays quiet; B gets its response; then A sends its request:

```text
start
connect a
connect b
send b "GET /echo/b HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv b eof
send a "GET /echo/a HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

With a sequential server, `recv b eof` receives nothing for 5 s and the transcript ends with `b timeout`, plus a harness error on stderr. With a concurrent server, B gets `b` and then A gets `a`.

### Implementation hints

- The listening socket stays in the main thread: `accept` in a loop and, for each connection, hand the work to a new thread or to the pool's queue. The main thread goes back to `accept` right away.
- Move into the connection function everything that used to live inside the loop: the buffer, reading the request, the response, and the close. None of it can be global.
- An error or exception in a thread must not bring the server down: catch it in the connection function and close only that connection.
- In C, create threads with `pthread_create` and release them with `pthread_detach`; pass the socket descriptor in memory owned by each thread, not in a variable the next `accept` overwrites.
- Hold the mutex only while you read or modify the notes, not while you write to the socket.

### How to test locally

Open a slow connection in one terminal and try curl in another:

```sh
python3 -c "import socket,time; s=socket.create_connection(('127.0.0.1',8080)); time.sleep(30)"
curl -i http://127.0.0.1:8080/echo/still-alive
```

(Any program that opens a connection and waits works; you can also run the test's scenario with the `run` command from the README.)

### When something fails

- **`b timeout`**: the server is still blocked on connection A. Check that `accept` returns right after handing the connection to another thread.
- **Responses get crossed (`from-a` reaches B)**: a buffer or request variable is shared between connections.
- **With 16 clients, the last ones time out**: your pool has fewer than 16 threads or your `listen` queue is very small.
- **`404` when reading a freshly created note from another connection**: each thread has its own list of notes; there must be only one.
- **Failures that come and go**: shared state accessed without a mutex, or a connection variable that is actually global.

### Acceptance criteria

- Serves B while A is connected and silent.
- Serves B while A has sent half a request.
- Serves B while A's body is incomplete.
- Two clients that alternate fragments each get their own response.
- Holds 16 half-finished clients and serves them in reverse order.
- A note created by one client is visible to clients that were already connected.
