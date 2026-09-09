## Basic Command Dispatch: PING and ECHO

In this stage, you will implement the Redis command dispatch engine, responding to the core diagnostic commands: `PING` and `ECHO`.

### Mental Model: Command Dispatch and Response Serialization

Redis command names are case-insensitive (`"PING"`, `"ping"`, or `"Ping"` are identical).

- **PING**: Without arguments, replies with simple string `+PONG\r\n`. If given an argument, replies with it as a bulk string.
- **ECHO <msg>**: Echoes the message back as a bulk string: `$<length>\r\n<msg>\r\n`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "execute"` and an array of `commands`. Dispatch each command and produce an array of exact RESP `replies`.

#### Input Format

```json
{
  "op": "execute",
  "commands": [["PING"], ["ECHO", "hola"]]
}
```

#### Output Format

```json
{
  "replies": ["+PONG\r\n", "$4\r\nhola\r\n"]
}
```

### Step-by-Step Implementation Guide

1. **Input validation**: Ensure `op === "execute"` and `commands` is an array.
2. **Execute each command**:
   - Extract command name in uppercase: `name = cmd[0].toUpperCase()`.
   - **If `PING`**:
     - If 0 arguments: return `"+PONG\r\n"`.
     - If 1 argument: return bulk string format.
   - **If `ECHO`**:
     - Return `"$" + arg.length + "\r\n" + arg + "\r\n"`.
   - Collect into `replies` array.
3. **Emit output**: Print compact JSON with `replies` to stdout.

### Acceptance Criteria

- ✅ `PING` returns `+PONG\r\n`.
- ✅ `ECHO` returns bulk string.
- ✅ Command names are case-insensitive.
- ✅ Invalid commands or malformed inputs exit non-zero with stderr `error`.
