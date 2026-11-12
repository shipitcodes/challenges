## Safe static files

Your server already routes by path and method and knows how to decode `%XX`. Time to use `--directory`: the `/files/…` route serves the files in that folder, with the right `Content-Type`, so you can open an HTML page with its CSS and images in the browser. And since you are turning text from the network into paths on your disk, you have to prevent a client from leaving that folder.

### Mental model: from URL to file, segment by segment

The path `/files/docs/guide/intro.txt` is translated like this: remove the `/files/` prefix, split the rest into **segments** on `/`, decode each segment separately, and join them to the `--directory` folder. Doing it per segment is what makes the translation safe: a decoded `%2F` stays **inside** a segment and you can reject it, instead of it becoming a new separator.

```mermaid
---
title: From /files/... to a file in --directory
---
flowchart TD
  path["path without query"] --> strip["remove /files/"]
  strip --> split["split on /"]
  split --> last{"last segment empty?"}
  last -->|"yes"| index["use index.html"]
  last -->|"no"| decode["decode each segment"]
  index --> decode
  decode -->|"invalid %"| bad["400"]
  decode --> safe{"any segment empty, dot, dot dot, or with / \ or NUL?"}
  safe -->|"yes"| forbidden["403"]
  safe -->|"no"| file{"is it a regular file?"}
  file -->|"no"| missing["404"]
  file -->|"yes"| ok["200 with the content"]
```

### This stage's contract

Add `/files/` to the route table as a prefix, with methods `GET, HEAD`. For each request:

1. Take what follows `/files/` (already without the query) and split it on `/`.
2. If the last segment is empty (the path ends in `/`, `/files/` included), replace it with `index.html`.
3. Decode each segment with your `%XX` function. If any is invalid: **400**.
4. If any decoded segment is empty, is `.` or `..`, or contains `/`, `\`, or the NUL byte: **403 Forbidden** (`Forbidden\n`). This covers `/files/../secret.txt`, `/files/%2e%2e/x`, `/files/docs%2F..%2Fx`, and `/files//x`. The rule is deliberately strict: even `/files/docs/../hello.txt`, which would stay inside the folder, gets 403.
5. Join the segments to `--directory`. If the result does not exist or is not a regular file (for example, it is a folder): **404**.
6. If it is a file, answer 200 with its exact content, `Content-Length` equal to its size, and the `Content-Type` from the table. Read the file on every request: if it changes on disk, the next response already carries the new content.

| Extension       | Content-Type                     |
| --------------- | -------------------------------- |
| `.html`, `.htm` | `text/html; charset=utf-8`       |
| `.css`          | `text/css; charset=utf-8`        |
| `.js`           | `text/javascript; charset=utf-8` |
| `.json`         | `application/json`               |
| `.txt`          | `text/plain; charset=utf-8`      |
| `.png`          | `image/png`                      |
| `.jpg`, `.jpeg` | `image/jpeg`                     |
| `.gif`          | `image/gif`                      |
| `.svg`          | `image/svg+xml`                  |
| `.pdf`          | `application/pdf`                |
| anything else   | `application/octet-stream`       |

The **extension** is what follows the last `.` of the file name (the last decoded segment), compared case-insensitively: `photo.JPG` is `image/jpeg`. If the name has no `.`, or the only `.` is the first character, there is no extension. `backup.tar.gz` has the extension `gz`, so it is `application/octet-stream`. Text types declare `charset=utf-8` so the browser shows accented characters correctly ([media types](https://www.iana.org/assignments/media-types/media-types.xhtml "IANA's official media type registry")).

### Example

```text
file hello.txt "Hello from a file!\n"
start
connect a
send a "GET /files/hello.txt HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv a eof
```

`file` creates the file inside the folder the harness passes as `--directory`:

```text
server start
a connect
a > GET /files/hello.txt HTTP/1.1\r\n
a > Host: localhost\r\n
a > Connection: close\r\n
a > \r\n
a < HTTP/1.1 200 OK\r\n
a < Content-Type: text/plain; charset=utf-8\r\n
a < Content-Length: 19\r\n
a < Connection: close\r\n
a < \r\n
a < Hello from a file!\n
a eof
```

Binary files show up in the transcript with `\xHH` escapes, for example `a < \x89PNG\r\n`.

### Implementation hints

- Check safety on the **decoded segments**, before touching the disk. Do not rely on normalizing the whole path and comparing prefixes: it is easy to get `..`, encoded slashes, or case differences wrong.
- Use your language's path-joining function only with segments you have already validated.
- Read the file as bytes and send it as is. A 40 KB file does not fit in a single disk read or a single socket write on every system: use complete reads and complete writes.
- For HEAD, `Content-Length` is the file size; your general HEAD rule already omits the body.
- An error opening or reading the file (permissions, for example) is answered as 404.

### How to test locally

```sh
mkdir -p public && printf '<h1>Hello</h1>\n' > public/index.html
# start your server with --directory ./public
curl -i http://127.0.0.1:8080/files/
curl -i --path-as-is http://127.0.0.1:8080/files/../main.c
```

Open `http://127.0.0.1:8080/files/` in your browser. curl normalizes `..` before sending the request; `--path-as-is` sends it unchanged.

### When something fails

- **The PNG arrives altered or shorter**: you read the file as text, or cut it at a `\x00` byte.
- **`photo.JPG` comes out as `application/octet-stream`**: compare the extension in lowercase.
- **`/files/docs` (a folder) gives 200 or a server error**: check that it is a regular file before reading it.
- **`/files/%2e%2e/secret.txt` gives 404 instead of 403**: you checked the segments before decoding them.
- **The second request in “the file changes” returns the old content**: you kept the file in memory at startup; read it on every request.
- **The large file arrives incomplete**: your write sent only part of it; write in a loop until everything is sent.

### Acceptance criteria

- `GET /files/hello.txt` serves the file as `text/plain; charset=utf-8`.
- Correct `Content-Type` for `.html`, `.css`, `.js`, `.json`, `.png`, `.JPG`, `.gif`, `.svg`, and `.pdf`, and `application/octet-stream` for unknown or missing extensions.
- Serves a file inside subdirectories.
- A path that ends in `/` serves that directory's `index.html`.
- A missing file or a directory without a trailing `/` gets 404.
- Any `..` segment gets 403, as do `%2e%2e`, an encoded slash (`%2F`), or an empty segment (`//`).
- Decodes names with spaces (`%20`) and UTF-8 (`%C3%A9`).
- `HEAD /files/hello.txt` returns the file's `Content-Length` without a body.
- Reads the file on every request: a change shows up without restarting.
- Serves a 40800-byte file completely.
