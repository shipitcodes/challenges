## Keep-alive and timeouts

Establishing new TCP connections for every single asset is costly. HTTP/1.1 introduced persistent connections (_Keep-Alive_) by default, but servers must enforce idle timeouts to prevent connection exhaustion.

### Mental Model: Connection Policy Rules

Determining whether to keep a connection open depends on three factors:

1. **Idle timeout**: If client has been idle longer than allowed (`idleMs > timeoutMs`), close connection due to `"idle-timeout"`.
2. **Explicit close**: If client sends `Connection: close`, close immediately with `"client-close"`.
3. **Protocol version defaults**:
   - In **HTTP/1.1**: Connections are persistent by default (`"active"`), unless closed or timed out.
   - In **HTTP/1.0**: Connections close by default (`"default-close"`), unless `Connection: keep-alive` was requested.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "connection-policy"`, `version`, `headers`, `idleMs`, and `timeoutMs`. Output whether the connection remains alive (`keepAlive`) and the underlying `reason`.

#### Input Format

```json
{
  "op": "connection-policy",
  "version": "HTTP/1.1",
  "headers": { "Connection": "keep-alive" },
  "idleMs": 1500,
  "timeoutMs": 1000
}
```

#### Output Format

```json
{
  "keepAlive": false,
  "reason": "idle-timeout"
}
```

### Step-by-Step Implementation Guide

1. **Time parameter validation**:
   - `idleMs` and `timeoutMs` must be non-negative ($\ge 0$).
   - If either is negative, write `error` to stderr and exit with code 1.
2. **Evaluate policy in priority order**:
   - **Step A: Check Timeout**: If `idleMs > timeoutMs`:
     `keepAlive = false`, `reason = "idle-timeout"`.
   - **Step B: Check Client Close**: If header has `Connection: close`:
     `keepAlive = false`, `reason = "client-close"`.
   - **Step C: Check HTTP/1.0**:
     - If `Connection: keep-alive`: `keepAlive = true`, `reason = "active"`.
     - Otherwise: `keepAlive = false`, `reason = "default-close"`.
   - **Step D: Check HTTP/1.1**:
     - Default persistent: `keepAlive = true`, `reason = "active"`.
3. **Emit output**: Print compact JSON with boolean `keepAlive` and string `reason`.

### Acceptance Criteria

- ✅ Closes with `idle-timeout` when idle time exceeds threshold.
- ✅ Honors client `Connection: close` requests.
- ✅ Correctly differentiates HTTP/1.0 and HTTP/1.1 defaults.
- ✅ Rejects negative time parameters with exit code 1 and stderr `error`.
