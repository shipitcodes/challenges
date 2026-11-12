## POST and a JSON API

You already serve files and know how to read `Content-Length` bodies. Now you will build what sits behind almost any web application: a small API that **creates** resources with `POST` and **reads** them with `GET`. You will keep JSON notes in the server's memory, check the content type the client sends, and answer with the codes and headers real APIs use.

### Mental model: create a resource and say where it went

A `POST` to a collection creates a new element. If everything goes well, the server answers **201 Created** and the [Location](https://www.rfc-editor.org/rfc/rfc9110#section-10.2.2 "RFC 9110: Location gives the URL of the newly created resource") header with the new resource's URL; the client then uses it to read it.

```mermaid
---
title: Create and read a note
---
sequenceDiagram
  participant C as Client
  participant S as Your server
  C->>S: POST /api/notes (application/json)
  S-->>C: 201 Created, Location: /api/notes/1
  C->>S: GET /api/notes/1
  S-->>C: 200, the stored JSON
```

The server does **not interpret** the JSON: it stores it exactly as it arrived, byte for byte, and returns it unchanged. Validating JSON syntax is a different project (Shipcode has a JSON parser one); what matters here is the protocol.

### The new routes

| Route              | Matches              | Methods     |
| ------------------ | -------------------- | ----------- |
| `/api/notes`       | exactly `/api/notes` | `POST`      |
| `/api/notes/` + id | prefix `/api/notes/` | `GET, HEAD` |

As in routing, any other method gets 405 with `Allow` (`Allow: POST` on the collection, `Allow: GET, HEAD` on a note).

**`POST /api/notes`** checks, in this order:

1. The **media type** in `Content-Type`: take the value up to the first `;` (if any), trim spaces and tabs from both ends, and compare it case-insensitively with `application/json`. `application/json; charset=utf-8` and `Application/JSON` are valid. If it does not match, or there is no `Content-Type`: **415 Unsupported Media Type** (`Unsupported Media Type\n`).
2. The body cannot be empty: if it is 0 bytes long, **400 Bad Request**.
3. If everything is fine, store the body under the next id (the first is 1, then 2, 3…) and answer **201**:

```text
HTTP/1.1 201 Created\r\n
Content-Type: application/json\r\n
Content-Length: 8\r\n
Location: /api/notes/1\r\n
Connection: close\r\n
\r\n
{"id":1}
```

The body is exactly `{"id":N}`, with no spaces and no final newline, and `Location` comes after `Content-Length`. A rejected request (415 or 400) does not consume an id.

**`GET /api/notes/<id>`** answers 200 with `Content-Type: application/json` and that note's stored bytes. The id must be a canonical decimal number: digits, no leading zeros, no sign. `abc`, `01`, an empty id (`/api/notes/`), or an id that does not exist get **404**. `HEAD` works as on any other route.

Notes live in the process's memory: restarting the server erases them and ids start again at 1.

### Example

A note with spaces, newlines, and UTF-8 is stored and returned unchanged. This is the body the test sends:

```json
{
  "title": "Café",
  "tags": ["a", "b"]
}
```

```text
start
connect a
send a "POST /api/notes HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 45\r\nConnection: close\r\n\r\n{\n  \"title\": \"Caf\xc3\xa9\",\n  \"tags\": [\"a\", \"b\"]\n}\n"
recv a eof
connect b
send b "GET /api/notes/1 HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
recv b eof
```

`b`'s response is the same JSON, with its final newline and the `\xc3\xa9` bytes of the “é”:

```text
b < HTTP/1.1 200 OK\r\n
b < Content-Type: application/json\r\n
b < Content-Length: 45\r\n
b < Connection: close\r\n
b < \r\n
b < {\n
b <   "title": "Caf\xc3\xa9",\n
b <   "tags": ["a", "b"]\n
b < }\n
b eof
```

### Implementation hints

- Store notes in a list or dynamic array: the id is its position plus one. Store a **copy** of the body bytes, not a reference to the connection buffer, which gets reused.
- Write a small function that extracts the media type from a `Content-Type`; it is the same logic real servers use to negotiate content.
- To validate the id, check the string (not empty, only digits, does not start with `0`) before converting it; that also avoids overflows.
- Build the `{"id":N}` body with text formatting: you do not need a JSON library to produce a number.
- This state is shared: in the concurrency stage, two clients will use it at the same time. Keep it in a single place from now on.

### How to test locally

```sh
curl -i -X POST -H 'Content-Type: application/json' --data '{"title":"Hello"}' http://127.0.0.1:8080/api/notes
curl -i http://127.0.0.1:8080/api/notes/1
curl -i -X POST -H 'Content-Type: text/plain' --data 'hello' http://127.0.0.1:8080/api/notes
```

### When something fails

- **415 for `application/json; charset=utf-8`**: you compare the whole value; cut at the `;` and trim whitespace.
- **The first valid id is 2 or 3**: you incremented the counter before validating the request.
- **`GET /api/notes/01` returns note 1**: you converted the id to a number without requiring it to be canonical.
- **The returned JSON changes**: you re-serialized it or converted it to text; return the stored bytes.
- **`Location` in another position**: it goes right after `Content-Length` and before `Connection`.

### Acceptance criteria

- `POST /api/notes` with JSON answers 201, `Location`, and `{"id":1}`.
- `GET /api/notes/1` returns the stored JSON byte for byte.
- Notes get consecutive ids 1, 2, 3 and each is read by its id.
- Accepts `application/json` with parameters such as `; charset=utf-8` and case-insensitively.
- A `POST` with `text/plain` or without `Content-Type` gets 415.
- A JSON `POST` with an empty body gets 400.
- A note that does not exist, or an id that is not a canonical decimal (`abc`, `01`, empty), gets 404.
- `GET /api/notes` gets 405 with `Allow: POST` and `DELETE /api/notes/1` gets 405 with `Allow: GET, HEAD`.
- `HEAD /api/notes/1` returns the note's headers without a body.
- Rejected `POST`s do not consume ids.
