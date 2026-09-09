## Atomic Transactions: MULTI and EXEC

Redis provides atomic command grouping via `MULTI` and `EXEC`. Commands issued inside a transaction are queued rather than executed immediately, and commit sequentially upon `EXEC`.

### Mental Model: Command Queuing and Atomic Commit

1. **MULTI**: Enters transaction mode. Replies with `+OK\r\n`.
2. **Inside transaction**: Regular commands are placed into a FIFO queue. The server immediately replies with `+QUEUED\r\n`.
3. **EXEC**: Executes all queued commands in order and bundles their responses into a single RESP array (`*N\r\n...`).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "transaction"`, an `initial` store dictionary, and `commands`. Manage the transactional queue and emit output replies.

#### Input Format

```json
{
  "op": "transaction",
  "initial": { "x": "0" },
  "commands": [["MULTI"], ["SET", "x", "1"], ["GET", "x"], ["EXEC"]]
}
```

#### Output Format

```json
{
  "replies": [
    "+OK\r\n",
    "+QUEUED\r\n",
    "+QUEUED\r\n",
    "*2\r\n+OK\r\n$1\r\n1\r\n"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Initialize store**: Seed store with entries from `initial`.
2. **Transaction state**: Maintain `inTransaction` boolean and a FIFO `queue`.
3. **Dispatch commands**:
   - **MULTI**: Set `inTransaction = true`, clear queue, return `"+OK\r\n"`.
   - **Commands while in transaction**: Append command to `queue`, return `"+QUEUED\r\n"`.
   - **EXEC**: Execute queued commands sequentially, bundle replies into a RESP array (`*N\r\n...`), and reset `inTransaction = false`.
4. **Emit output**: Print JSON object with `replies`.

### Acceptance Criteria

- ✅ `MULTI` activates queuing mode with `+OK\r\n`.
- ✅ Commands inside transaction return `+QUEUED\r\n`.
- ✅ `EXEC` executes all queued commands and returns combined RESP array.
