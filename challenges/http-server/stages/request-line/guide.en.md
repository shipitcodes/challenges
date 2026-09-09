## Request line

The very first line of an HTTP request communicates the client's intent: what action to perform, on what resource, and using which protocol version. In this stage, you will parse and validate it strictly.

### Mental Model: The Three Parts of a Request Line

An HTTP request line always contains exactly three parts separated by single spaces:

```text
GET /index.html?lang=es HTTP/1.1
 │         │               │
 │         │               └── 3. Protocol version (e.g. HTTP/1.1)
 │         └────────────────── 2. Request target / URI
 └──────────────────────────── 1. HTTP method (e.g. GET, POST, DELETE)
```

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "parse-request-line"` and extract the fields `method`, `target`, and `version`.

#### Input Format

```json
{
  "op": "parse-request-line",
  "line": "GET /hello?x=1 HTTP/1.1"
}
```

#### Output Format

```json
{
  "method": "GET",
  "target": "/hello?x=1",
  "version": "HTTP/1.1"
}
```

### Step-by-Step Implementation Guide

1. **Input validation**: Parse JSON from stdin. If `line` is missing, empty, or `op` is not `"parse-request-line"`, write `error` to stderr and exit with code 1.
2. **Split by single space**:
   - Split `line` by single space delimiter `" "`.
   - **Strict rule**: There must be **exactly 3 parts**.
   - If there are fewer than 3 parts (e.g. `"GET /"`) or more than 3 parts (e.g. `"GET / HTTP/1.1 EXTRA"`), reject with `error` on stderr and exit code 1.
3. **Map components**:
   - `method`: First part (e.g. `"GET"`, `"POST"`, `"DELETE"`, etc.).
   - `target`: Second part (e.g. `"/hello?x=1"`, `"*"`).
   - `version`: Third part (e.g. `"HTTP/1.1"`, `"HTTP/1.0"`).
4. **Emit output**: Print compact JSON with `method`, `target`, and `version` to stdout.

### Common Pitfalls to Avoid

- **Collapsing multiple spaces**: Do not use broad whitespace regexes that silently forgive extra spaces prohibited by the HTTP specification.
- **Modifying query parameters**: Preserve the target verbatim, including queries and percent-encoded characters.

### Acceptance Criteria

- ✅ Accurately parses method, target, and version.
- ✅ Handles standard and custom HTTP verbs.
- ✅ Fails on malformed request lines with exit code 1 and stderr `error`.
