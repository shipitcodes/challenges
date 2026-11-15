## ECHO and Redis's exact errors

You already have a TCP server that frames RESP commands and answers `PING`. Now add [ECHO](https://redis.io/docs/latest/commands/echo/ "Returns its only argument") and, above all, the error replies: a real client (and these tests) expects the same bytes Redis sends when a command does not exist, has the wrong number of arguments, or arrives as broken RESP.

### Mental model: a command table

Redis looks each command up in a table. Each entry has a name and an **arity**: the number of words in the command, counting the name. A positive arity is exact (`ECHO` is 2: `ECHO message`); a negative arity means "at least" (`PING` is -1: the name plus optional words). Before running a command:

1. Lowercase the name and look it up. If it is not in the table, reply with the _unknown command_ error.
2. If the number of words breaks the arity, reply with the _wrong number of arguments_ error.
3. Only then run the command, which may still check its own arguments (`PING` accepts at most one message).

Every later stage adds rows to this table, so build it now.

### The contract

- `ECHO message` returns the message as a bulk string, byte for byte: `ECHO hola` → `$4\r\nhola\r\n`; `ECHO ""` → `$0\r\n\r\n`.
- Unknown command: `-ERR unknown command '<name>', with args beginning with: ` followed, for each argument, by `'<argument>' ` (the argument in single quotes and a space). The name is repeated **as the client sent it**, and the line keeps a trailing space before `\r\n`, even with no arguments:

```text
A> NOSUCHCMD
A< -ERR unknown command 'NOSUCHCMD', with args beginning with: \r\n
A> nosuchcmd a b
A< -ERR unknown command 'nosuchcmd', with args beginning with: 'a' 'b' \r\n
```

- Wrong arity: `-ERR wrong number of arguments for '<name>' command`, with the name **in lowercase**, whatever case the client used. `ECHO` and `EcHo a b` both get `'echo'`; `PING a b` gets `'ping'`.
- An error reply does not close the connection: the next command works normally, and in a pipeline every command still gets its reply, in order.

The tests only use short, printable arguments in the unknown-command message. (Redis truncates that list at about 128 characters and replaces control characters with spaces; that is not assessed.)

### Broken protocol

When the bytes after `*` are not valid RESP, Redis cannot know where the next command starts, so it replies with an error and **closes the connection**. Commands that were already complete in the buffer are answered first. There are three cases:

- The element count after `*` is not an integer: `-ERR Protocol error: invalid multibulk length`.
- An array element does not start with `$`: `-ERR Protocol error: expected '$', got '<byte>'`, with the byte that was there.
- A bulk length is not an integer ≥ 0 (`$-1` is not valid in a request): `-ERR Protocol error: invalid bulk length`.

```text
A> "*1\r\n$4\r\nPING\r\n*1\r\n+x\r\n"
A< +PONG\r\n
A< -ERR Protocol error: expected '$', got '+'\r\n
A< (closed)
```

Only report a protocol error once you have the bytes that prove it; if the line is not complete yet, keep waiting. Real Redis also accepts _inline_ commands, plain lines like `PING\r\n` typed through telnet. The tests always send arrays, so inline support is optional and not assessed.

### Implementation direction

- Represent the table as a map from lowercase name to arity and handler.
- Your parser from the previous stage now needs a third outcome, _protocol error with this message_. After writing the error, close the connection and stop reading from it.
- Build error replies as `-` + text + `\r\n`; keep the exact capitalization and punctuation shown here.
- Make bulk replies from bytes: an `ECHO` of 6000 bytes must come back intact, even if it arrived in several reads.

### Testing locally

After running your `build` line:

```sh
sh harness/run.sh <<'EOF'
A: ECHO "hola mundo"
A: NOSUCHCMD a b
A: EcHo
raw B "*x\r\n"
read B
read B
EOF
```

### Debugging

- `unknown-command-error` differs only at the end: you are missing the space after the last `'…'`, or the space after `beginning with:`.
- `echo-wrong-arity` shows `'ECHO'` or `'EcHo'`: the arity error uses the lowercase name; only the unknown-command error repeats the name as sent.
- `protocol-error-*` stays at `(timeout)` instead of `(closed)`: you wrote the error but kept the connection open.
- `replies-before-protocol-error` loses the `+PONG`: you discarded the commands that were already complete when you found the error.
- `echo-large-argument` gets `(timeout)`: you assume a command fits in one read, or your buffer has a fixed size.

### Acceptance criteria

- `echo-returns-bulk`: `ECHO hola` and `echo "hola mundo"` return their argument as a bulk string.
- `echo-is-binary-safe`: `ECHO` returns empty strings, `\r\n`, tabs and UTF-8 bytes intact.
- `echo-large-argument`: a 6000-byte argument comes back complete.
- `unknown-command-error`: unknown commands get the exact message, with and without arguments, and the connection keeps working.
- `echo-wrong-arity`: `ECHO` with zero or two arguments returns the arity error for `'echo'`.
- `ping-wrong-arity`: `PING a b` returns the arity error for `'ping'`; `PING` still works.
- `errors-keep-pipeline-order`: in a pipeline, errors and normal replies arrive in order.
- `protocol-error-unexpected-type`: an element that is not `$…` gets `expected '$', got ':'`, the connection closes, and other clients keep working.
- `protocol-error-bad-lengths`: an invalid array or bulk length gets its error and the connection closes.
- `replies-before-protocol-error`: commands before the broken one are answered before the error.
