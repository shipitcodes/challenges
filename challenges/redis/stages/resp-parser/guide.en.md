## A real Redis server from the first stage

In this project you build a server that speaks the Redis protocol. It is a real program: it listens on a TCP port, any Redis client can connect to it (including the official [redis-cli](https://redis.io/docs/latest/develop/tools/cli/ "Redis's command-line client")), and the tests talk to it over sockets, the same way an application would. In this first stage your server learns to accept connections, cut the incoming bytes into commands and answer `PING`.

### What your program receives

The tests start your server as a standalone process, with the same options as `redis-server`:

```text
<your server> --port 21234 --dir /tmp/shipcode-redis.ab12/data --dbfilename dump.rdb
```

- `--port N`: the port to listen on, on `127.0.0.1`. It changes on every run, so never hard-code it.
- `--dir DIR` and `--dbfilename NAME`: where the snapshot lives. You will use them in the _Snapshots and restart_ stage; until then, accept them and ignore them. The last stage adds `--save "S N"`.

The starter already reads these options and then stops on purpose with `error: implementa el servidor…` and exit code 1: until you replace that line, every test fails. Your server must keep running until someone stops it. The harness ends it with `SIGKILL`, so you do not need a shutdown command. Anything your server prints (stdout or stderr) appears in the test's stderr, never in the transcript, so you can log freely.

Use only your language's standard library: sockets, threads, `selectors` and similar are allowed; Redis or RESP libraries are not.

### RESP in a nutshell

[RESP](https://redis.io/docs/latest/develop/reference/protocol-spec/ "Redis Serialization Protocol: the request and reply format of Redis") is the Redis protocol. Each value starts with one byte that gives its type, and every line ends in `\r\n` (CR LF). A client always sends a command as an **array of bulk strings**:

```text
*2\r\n$4\r\nPING\r\n$5\r\nhello\r\n
```

- `*2\r\n`: an array of 2 elements.
- `$4\r\nPING\r\n`: a bulk string of 4 bytes, `PING`, followed by `\r\n`.
- `$5\r\nhello\r\n`: a bulk string of 5 bytes.

The length counts **bytes**, not characters (`é` is 2 bytes in UTF-8), and it is what tells you where the string ends: a bulk string may contain `\r\n` or any other byte. Replies use five types:

- Simple string, `+`: `+PONG\r\n`. Short statuses.
- Error, `-`: `-ERR syntax error\r\n`.
- Integer, `:`: `:3\r\n`.
- Bulk string, `$`: `$5\r\nhello\r\n`, or `$-1\r\n` for "null".
- Array, `*`: `*2\r\n$1\r\na\r\n$1\r\nb\r\n`, or `*-1\r\n` for a null array.

This stage only needs `PING`:

- `PING` replies `+PONG\r\n`.
- `PING message` replies with the message as a bulk string: `PING hello` → `$5\r\nhello\r\n`.
- Command names ignore letter case: `ping`, `PING` and `PiNg` are the same command.

### Mental model: TCP delivers bytes, not messages

TCP is a byte stream. One read can return half a command, three commands at once, or a command cut between `\r` and `\n`. The protocol, not the reads, marks where each command ends. So each connection needs its own buffer:

1. Read whatever arrived and append it to the connection's buffer.
2. While the buffer starts with a complete command, take it out and answer it.
3. Keep the incomplete tail for the next read.
4. When a read returns 0 bytes (end of file), the client left: close the connection and go back to accepting, even if a command was half sent.

In this stage you may serve one connection at a time: accept, serve it until it closes, accept the next one. The _Many clients at once_ stage will make it concurrent.

```mermaid
---
title: How a test reaches your server
---
flowchart LR
  scenario[Scenario on stdin] --> harness[harness/run.sh]
  harness --> client[Test client]
  client -- RESP over TCP --> server[Your server]
  server -- replies --> client
  client --> transcript[Transcript on stdout]
```

### How the tests talk to your server

Each test is a **scenario**: a small script that the harness (`harness/run.sh`, do not modify it) plays against your server through an independent client written in your track's language. The harness:

1. picks a free port between 20000 and 29999 and starts your server with `--port`, `--dir` and `--dbfilename`, in an empty working directory;
2. waits until the port accepts connections. To check, it opens a connection and closes it right away without sending anything, so your server must survive a client that leaves immediately;
3. plays the scenario line by line, waiting for each expected reply before running the next line, and prints a transcript on stdout;
4. kills the server and deletes its temporary files.

Scenario lines:

- `A: PING hello`: on connection `A` (opened on first use), send the command as an array of bulk strings and wait for one reply.
- `send A PING`: send a command without waiting for its reply (pipelining).
- `raw A "*1\r\n$4\r\nPI"`: send these exact bytes, without waiting. Used for fragments and malformed input.
- `read A 2`: wait for 2 replies on `A` (1 if you omit the number).
- `connect A B`: open these connections now, without sending anything.
- `close A`: the client closes `A`. Using `A` again opens a new connection.
- `sleep 1500`: wait 1500 ms.
- `restart`: kill the server with `SIGKILL`, as in a crash, and start it again with the same `--dir`. `restart --dbfilename other.rdb` changes an option for that start and the following ones.
- `range A 95 100 TTL k`: like `A:`, but an integer reply between 95 and 100 prints as `(integer in 95..100)`. Used where the exact number depends on the clock.

Words are separated by spaces. `"..."` quotes a word and accepts the escapes `\r`, `\n`, `\t`, `\\`, `\"` and `\xHH` (any byte in hexadecimal). Lines that start with `#` are comments.

Transcript lines:

- `A> …`: what connection `A` sent, as written in the scenario.
- `A< …`: one complete reply received on `A`, byte for byte. Printable ASCII appears as is; `\r`, `\n`, `\t` and `\\` are escaped, and any other byte appears as `\xHH`.
- `A< (closed)`: the server closed the connection.
- `-- …`: a `connect`, `close`, `sleep` or `restart` line, repeated as is.

If a reply takes more than 3 seconds, the client prints `A< (timeout)` and stops with exit code 1. If your server exits on its own, the harness reports its exit code on stderr and also stops with exit code 1. Every test expects exit code 0 and exactly the transcript shown.

For example, the test `command-split-across-writes` sends a command in three pieces:

```text
raw A "*2\r\n$4\r\nPI"
sleep 100
raw A "NG\r\n$5\r\nhel"
sleep 100
raw A "lo\r\n"
read A
```

Your server must answer only once the command is complete:

```text
A> "*2\r\n$4\r\nPI"
-- sleep 100
A> "NG\r\n$5\r\nhel"
-- sleep 100
A> "lo\r\n"
A< $5\r\nhello\r\n
```

And `pipelined-commands` sends three commands in a single write; you must answer all three, in order:

```text
A> "*1\r\n$4\r\nPING\r\n*2\r\n$4\r\nPING\r\n$3\r\nabc\r\n*1\r\n$4\r\nping\r\n"
A< +PONG\r\n
A< $3\r\nabc\r\n
A< +PONG\r\n
```

### Implementation direction

- Open a listening socket on `127.0.0.1` and the given port, and accept connections in a loop ([listen and accept](ref:listen "Opens a TCP port and waits for clients")). Setting the `SO_REUSEADDR` option, as Redis does, lets you restart quickly on the same port; Go and Rust enable it for you.
- Read into a buffer of bytes ([reading from a socket](ref:read-bytes "Returns the bytes available, up to a maximum; 0 bytes means the client closed")). Do not decode to text before parsing, and do not read "lines": a bulk string can contain `\r\n`.
- Write a function that looks at the start of the buffer and answers one of three things: _here is a complete command and it used N bytes_, _not enough bytes yet_, or _this is not valid RESP_. Fragment of the idea, in pseudocode:

```text
line_end = find "\r\n" in buffer starting at position
if not found: return INCOMPLETE
count = integer between "*" and line_end
for each of the count elements:
    expect "$", read the length line, then require length + 2 more bytes
    if they have not arrived yet: return INCOMPLETE
```

- Build each reply as bytes and write it to the same connection, in the same order as the commands.
- Look up the command by name with its letters uppercased (or lowercased) before comparing.

### Testing locally

From the project root, run the `build` line of your `shipcode.yml` (Go and Rust; Python does not compile) and play a scenario:

```sh
sh harness/run.sh <<'EOF'
A: PING
A: PING hello
EOF
```

You should see `A> PING`, `A< +PONG\r\n`, `A> PING hello` and `A< $5\r\nhello\r\n`. To copy any test, paste its stdin between the `EOF` lines. You can also try it by hand: start your server with `--port 6380` and, in another terminal, run `redis-cli -p 6380 PING`. In interactive mode `redis-cli` first sends `COMMAND DOCS`; an "unknown command" error is fine there. When the scenarios pass, run `shipcode test`, and `shipcode submit` to record your progress. Every later run re-runs these tests too.

### Debugging

- `A< (timeout)` in `command-split-across-writes` or `split-between-cr-and-lf`: you expect each command to arrive in a single read, or you throw away the incomplete tail of the buffer.
- Only the first reply of `pipelined-commands` arrives: you process one command per read instead of draining the buffer.
- `sequential-connections` or `disconnect-mid-command` hang on `B` or `C`: after a client leaves you stop accepting, or you never noticed the end of file (a read that returns 0 bytes).
- `the server exited before accepting connections`: your server failed while starting; the error it printed appears just above. Also check that the harness's check connection, which closes without sending anything, does not crash it.
- Wrong lengths in `bulk-payloads-are-binary-safe`: you are counting characters instead of bytes, or you cut the payload at the first `\r\n`.

### Acceptance criteria

- `ping-replies-pong`: `PING` replies `+PONG\r\n`.
- `command-names-ignore-case`: `ping` and `PiNg` also reply `+PONG\r\n`.
- `ping-message-returns-bulk`: `PING hello` and `PING "hello world"` return the message as a bulk string.
- `bulk-payloads-are-binary-safe`: empty messages, messages with `\r\n`, UTF-8 and 120 bytes keep every byte and the exact length.
- `several-commands-per-connection`: one connection sends four commands, one after another, and gets four replies.
- `pipelined-commands`: three commands in one write get three replies in order.
- `command-split-across-writes`: a command that arrives in three pieces gets a single reply when complete.
- `split-between-cr-and-lf`: pieces that separate `\r` from `\n` are joined correctly.
- `pipeline-ending-mid-command`: a complete command is answered while the next one is still incomplete.
- `sequential-connections`: three connections, opened one after another, are all served.
- `disconnect-mid-command`: a client that leaves in the middle of a command does not stop the server.
