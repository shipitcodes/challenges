## Secure static files

A web server serves assets such as CSS, JavaScript, and images, but must **never** let malicious users escape into sensitive system files via _Directory Traversal_ attacks.

### Mental Model: Path Normalization and MIME Types

When serving a static file:

1. Combine base directory (`root`) with requested file path (`target`).
2. **Normalize** the resolved path (collapsing `..` and `.`).
3. **Security check**: The normalized path must strictly start with `root`. If it escapes (e.g. `/srv/public/../secret.txt` resolves to `/srv/secret.txt`), abort immediately.
4. Set the exact deterministic `Content-Type` based on file extension.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "static"`, `root`, and `target`. Calculate the safe normalized absolute `path` and its `contentType`.

#### Input Format

```json
{
  "op": "static",
  "root": "/srv/public",
  "target": "/css/app.css"
}
```

#### Output Format

```json
{
  "path": "/srv/public/css/app.css",
  "contentType": "text/css; charset=utf-8"
}
```

### Step-by-Step Implementation Guide

1. **Syntax validation**:
   - `target` must start with `/`. If not (e.g. `"style.css"`), write `error` to stderr and exit with code 1.
2. **Normalize and prevent directory traversal**:
   - Join: `fullPath = path.normalize(root + target)`.
   - Verify that `fullPath.startsWith(root)`.
   - If an escape attempt is detected (such as `"/../secret.txt"`), emit `error` to stderr and exit with code 1.
3. **Determine `Content-Type`**:
   - Check extension and map to MIME type:
     - `.html` -> `"text/html; charset=utf-8"`
     - `.css` -> `"text/css; charset=utf-8"`
     - `.js` -> `"application/javascript; charset=utf-8"`
     - `.json` -> `"application/json; charset=utf-8"`
     - `.png` -> `"image/png"`
     - `.jpg` or `.jpeg` -> `"image/jpeg"`
4. **Emit output**: Print JSON object with `path` and `contentType`.

### Acceptance Criteria

- ✅ Resolves safe normalized absolute path.
- ✅ Correctly assigns MIME types with charset.
- ✅ Rejects path traversal attempts with exit code 1 and stderr `error`.
