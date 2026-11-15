## Many clients at once

Your server frames RESP, answers `PING` and `ECHO`, and reports errors like Redis. But it still serves one connection at a time: while a client is connected and silent, everybody else waits. A real Redis serves thousands of connections at the same time. In this stage your server must keep every connection moving independently.

### Mental model: one loop, many connections

Redis runs a single thread with an **event loop**. It asks the operating system which sockets have data ([poll](https://man7.org/linux/man-pages/man2/poll.2.html "Waits until one of several file descriptors is ready to read or write"), `epoll`, `kqueue`), reads what is available from each one, appends it to that connection's buffer, runs every complete command and goes back to waiting. No read ever blocks, so a slow or silent client never stops the others. Since commands run one after another in the same thread, no two commands ever touch the data at the same time.

```mermaid
---
title: An event loop
---
flowchart TD
  wait[Wait until some socket is ready] --> which{Which one?}
  which -- listening socket --> accept[Accept and register the new connection]
  which -- a client --> read[Read the available bytes into its buffer]
  read --> run[Run each complete command and queue its reply]
  run --> write[Write the replies to that client]
  accept --> wait
  write --> wait
```

You may choose how to get there; the tests only observe the behavior:

- **Event loop** with non-blocking sockets: the Redis model. In Python, the [standard multiplexing module](ref:concurrency "Tools to serve several connections from one program") gives you `select`/`epoll` portably.
- **One thread (or goroutine) per connection**: each one blocks on its own reads. This is the natural option in Go, whose runtime already multiplexes goroutines over an event loop, and in Rust, whose standard library has threads but no `poll`. If you use threads, protect the shared data with a [lock](ref:mutex "Lets only one thread at a time use the protected data") and hold it for the whole command, so commands still run one at a time, as in Redis. That matters from the next stage on, when connections start sharing keys.

Either way, each connection keeps its own buffer and its own state. A partial command on `A` must never mix with the bytes of `B`.

### The contract

- A connection that is open but sends nothing does not stop others from being served.
- A command half sent on one connection does not block other connections; it completes when its remaining bytes arrive.
- Each reply goes back on the connection that sent the command, in that connection's order.
- At least twenty connections can be open at the same time and be served in any order.
- A client that leaves, cleanly or abruptly (with replies it never read), only affects its own connection. Errors when reading from or writing to one socket must close that connection, never the server.

The test `partial-command-does-not-block` shows the central idea: `B` gets its reply while `A` is still in the middle of its command.

```text
A> "*2\r\n$4\r\nECHO\r\n$5\r\nhel"
B> ECHO world
B< $5\r\nworld\r\n
A> "lo\r\n"
A< $5\r\nhello\r\n
```

And in `replies-go-to-their-connection`, two clients pipeline commands and read them back in a different order than they were sent:

```text
A> ECHO a1
B> ECHO b1
A> ECHO a2
B< $2\r\nb1\r\n
A< $2\r\na1\r\n
A< $2\r\na2\r\n
```

### Implementation direction

- Separate "connection handling" from "running a command". The function that runs a command receives the words and returns the reply bytes; it does not touch sockets. The loop or each thread takes care of reading, buffering and writing.
- With an event loop, register the listening socket and every client socket; when a client is readable, read once (not until the end), process complete commands and write. If a write cannot send everything, keep the rest and send it when the socket becomes writable.
- With threads, start one per accepted connection and let the main thread go straight back to `accept`.
- A peer that disconnects abruptly makes reads or writes fail with "connection reset" or "broken pipe". Treat those errors as the end of that connection. Go, Rust and Python already ignore the `SIGPIPE` signal for sockets, so a failed write returns an error instead of killing the process.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
connect A
B: PING
raw A "*2\r\n$4\r\nECHO\r\n$2\r\nhi"
C: ECHO still-working
raw A "\r\n"
read A
EOF
```

You can also open two `redis-cli -p 6380` sessions by hand: with a one-connection-at-a-time server, the second one hangs.

### Debugging

- `B< (timeout)` in `idle-connection-does-not-block`: your server is still busy with `A`. The main loop must not block on a single client.
- `twenty-connections-at-once` only answers `C01` or hangs on `C20`: you serve clients in the order they connected, or you only accept a new client after the previous one finished.
- `interleaved-partial-pipelines` mixes bytes from `A` and `B`: the buffer is shared instead of per connection.
- `abrupt-disconnect-with-unread-replies` ends with `the server exited unexpectedly`: an error while writing to or reading from the departed client propagated up to the whole server. Catch it per connection.

### Acceptance criteria

- `idle-connection-does-not-block`: while `A` is open and silent, `B` gets `+PONG`, and then `A` is served too.
- `partial-command-does-not-block`: `B` gets its `ECHO` while `A`'s command is half sent; `A` gets its reply when it completes.
- `replies-go-to-their-connection`: each client receives only its own replies, in its order.
- `twenty-connections-at-once`: twenty open connections are served from the last to the first.
- `closing-one-client-keeps-others`: closing `B` leaves `A`, `C` and a new `D` working.
- `abrupt-disconnect-with-unread-replies`: a client that leaves without reading its replies does not crash the server.
- `interleaved-partial-pipelines`: two clients interleave pipelines and fragments, and each one receives its replies intact.
