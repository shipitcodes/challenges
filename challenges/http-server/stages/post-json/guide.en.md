## POST and JSON

In modern web APIs, clients send structured data formatted as JSON inside POST or PUT bodies. In this stage, you will validate the `Content-Type` header and safely deserialize the payload.

### Mental Model: Content-Type Negotiation and Safe Deserialization

When receiving JSON payloads:

1. Verify that `contentType` equals `application/json`. If another type like `text/plain` is sent, reject the request.
2. The payload must be well-formed JSON. If empty, truncated, or syntactically invalid, handle the failure cleanly.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "json-body"`, `contentType`, and the `body` string. Parse the body and return it wrapped under `value`.

#### Input Format

```json
{
  "op": "json-body",
  "contentType": "application/json",
  "body": "{\"name\":\"Ana\"}"
}
```

#### Output Format

```json
{
  "value": {
    "name": "Ana"
  }
}
```

### Step-by-Step Implementation Guide

1. **Validate `contentType`**:
   - Must strictly be `"application/json"`.
   - If different (e.g. `"text/plain"`) or missing, write `error` to stderr and exit with code 1.
2. **Validate payload**:
   - If `body` is empty, write `error` to stderr and exit with code 1.
3. **Safe JSON parse**:
   - Attempt to parse `body`.
   - If malformed (e.g. syntax error or unclosed string), catch error, emit `error` to stderr and exit with code 1.
4. **Emit output**:
   - Wrap the parsed result into `{"value": <parsed_data>}` and print to stdout.

### Acceptance Criteria

- ✅ Deserializes JSON objects and arrays accurately.
- ✅ Validates `application/json` Content-Type requirement.
- ✅ Rejects empty bodies and malformed JSON with stderr `error` and non-zero exit code.
