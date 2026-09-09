## Routing

The router matches incoming requests to handlers based on HTTP method and path, extracting path parameters (like `:id`) and query strings.

### Mental Model: Route Patterns and Parameters

Registered routes take the form `"METHOD /pattern"` (e.g. `"GET /users/:id"`).
When a request arrives with target `"/users/42?full=1"`:

1. Separate clean path (`"/users/42"`) from query string (`"full=1"`).
2. Split path into segments: `["users", "42"]`.
3. Match against patterns: colon-prefixed segments (`:id`) capture dynamic values (`{"id": "42"}`).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "route"`, `method`, `target`, and registered `routes`. Find the matching route and return its `route` string, extracted `params`, and parsed `query`.

#### Input Format

```json
{
  "op": "route",
  "method": "GET",
  "target": "/users/42?full=1",
  "routes": ["GET /", "GET /users/:id"]
}
```

#### Output Format

```json
{
  "route": "GET /users/:id",
  "params": { "id": "42" },
  "query": { "full": "1" }
}
```

### Step-by-Step Implementation Guide

1. **Validation**:
   - The `target` must start with `/`. If not (e.g. `"users/42"`), emit `error` on stderr and exit with code 1.
   - If `method` is empty or `op` is not `"route"`, exit with code 1.
2. **Split path and query**:
   - Split at the first `?`.
   - Left side is `path`. Right side is query string. Parse `key=value` pairs separated by `&` into `query: { key: value }`. Default to `{}`.
3. **Match registered routes**:
   - For each route in `routes`, split into registered method and pattern.
   - If methods do not match, skip.
   - Split path and pattern by `/`. If segment lengths differ, skip.
   - Compare segment by segment: if pattern segment begins with `:`, capture `params[name] = segment`. Otherwise, strings must match identically.
4. **Emit matched result**: Print compact JSON with `route`, `params`, and `query`.
5. **No match**: If no registered route matches, write `error` to stderr and exit with code 1.

### Acceptance Criteria

- ✅ Matches static paths correctly.
- ✅ Extracts dynamic path parameters with `:param`.
- ✅ Parses query parameters into key-value map.
- ✅ Rejects targets not starting with `/` with stderr `error` and exit code 1.
