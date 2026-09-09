## JSON-RPC 2.0 Framing Loop (Ping)

The Model Context Protocol (MCP) relies on **JSON-RPC 2.0** over standard input/output streams (`stdin` / `stdout`), framed by newline delimiters (`\n`).

### Mental Model: Stdio JSON-RPC Communication

- **Client Request**: Arrives via stdin: `{"jsonrpc": "2.0", "id": 1, "method": "ping"}`.
- **Request ID**: Can be numeric or string (`1` or `"p-2"`). The response must echo the exact ID.
- **Ping Response**: Responds with an empty object under `result`: `{"jsonrpc": "2.0", "id": <id>, "result": {}}`.

### Your Goal in this Stage

Listen on **stdin** line by line, handle `"ping"` requests, and emit matching JSON-RPC responses to **stdout**.

#### Input Format

```json
{ "jsonrpc": "2.0", "id": 1, "method": "ping" }
```

#### Output Format

```json
{ "jsonrpc": "2.0", "id": 1, "result": {} }
```

### Step-by-Step Implementation Guide

1. **Line reader**: Process newline-separated lines from stdin.
2. **Parse JSON**: Extract `jsonrpc`, `id`, and `method`.
3. **Handle `"ping"`**: Construct response with matching `id` and empty `result: {}`.
4. **Emit output**: Print JSON string with trailing newline to stdout.

### Acceptance Criteria

- ✅ Echoes the incoming `id` (supports number and string types).
- ✅ Returns `result: {}` for `"ping"` requests.
