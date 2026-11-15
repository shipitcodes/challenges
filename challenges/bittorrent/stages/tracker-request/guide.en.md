## Asking the tracker

`bt info` already knows the tracker URL (`announce`), the file length and the
info hash. To find peers, a client **announces** itself to that tracker with an
HTTP GET request and receives a bencoded dictionary. In this stage you add
`bt peers FILE.torrent`, which sends the announce and reads the answer. The
tests start a real HTTP server on your machine, so this is your first network
code.

```mermaid
---
title: Announce
---
sequenceDiagram
  participant bt as bt peers
  participant tr as tracker (127.0.0.1)
  bt->>tr: GET /announce?info_hash=...&peer_id=...&left=...
  tr-->>bt: 200 OK, body d8:intervali1800e5:peers0:e
  Note over bt: prints interval and peers
```

## The announce request

Build the URL from `announce`: append `?` (or `&` if `announce` already
contains a `?`) and these seven parameters, which
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Tracker requests and responses") defines:

| Parameter    | Value in this project                              |
| ------------ | -------------------------------------------------- |
| `info_hash`  | the 20 raw bytes of the info hash, percent-encoded |
| `peer_id`    | `-SC0001-shipcode0001` (always these 20 bytes)     |
| `port`       | `6881`                                             |
| `uploaded`   | `0`                                                |
| `downloaded` | `0`                                                |
| `left`       | the torrent's `length`                             |
| `compact`    | `1`                                                |

The tracker reads parameters by name, so their order does not matter; send no
other parameters. The peer id is fixed so the tests are reproducible (real
clients generate one per session, see
[BEP 20](https://www.bittorrent.org/beps/bep_0020.html "Peer ID conventions")).
Your client does not accept incoming connections; `6881` is just the
conventional value.

### Percent-encoding bytes

`info_hash` is binary: its 20 bytes can be anything, including `&`, `=`, `%`,
space or 0xFF. Encode **every byte** as `%` plus two hex digits, except the
unreserved characters `A-Z a-z 0-9 - . _ ~`, which may stay as they are
([RFC 3986](https://www.rfc-editor.org/rfc/rfc3986#section-2.1 "Percent-encoding in URIs")).
Never write `+` for a space: the test tracker, like many real ones, reads `+`
as a literal plus sign. Work on the bytes directly; encoding a text conversion
of the hash changes bytes above 0x7F.

## The answer

Accept only status 200. The body must be a bencoded dictionary:

- If it has `failure reason`, the tracker refused: fail with an error message
  that includes that text.
- Otherwise `interval` (an integer) and `peers` (a byte string) are required.
  Ignore other keys such as `complete` or `min interval`.

Print:

```text
interval: <interval>
peers: <number of peers>
```

In this stage the tests always answer with an empty peer list (`5:peers0:`), so
the second line is `peers: 0`. The next stage decodes the list. Fail with
`error:` and status 1 if the tracker cannot be reached, answers another status,
sends invalid bencode, or omits `interval` or `peers`.

## The test swarm

Scenarios from now on use `swarm`, a fake network the harness provides. A
script describes each listener; `swarm start` binds every listener on
`127.0.0.1` with an ephemeral port and waits until they are ready; `swarm port
NAME` prints a port; `swarm stop` stops everything and prints a report. An
`http` listener answers each request with its next `reply STATUS BYTES...`
(hex, `"text"` or both) and records the request: the report prints its method
and path, then every query parameter **decoded and re-encoded canonically**
(`%XX` in uppercase except unreserved characters), sorted by name. Different
valid encodings of the same bytes therefore produce the same report. The README
of your starter documents the whole script format.

Because the port changes on every run, the scenario builds the torrent after
starting the swarm: `${#url}` is the byte length of the URL, which is exactly
what bencode needs before the colon.

## Example

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali1800e5:peers0:e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
```

stdout (your client's two lines, then the report of `swarm stop`):

```text
interval: 1800
peers: 0
http tracker: GET /announce
  compact=1
  downloaded=0
  info_hash=%7B%5E%91%8F6I%08%AF%AB%93~%CD%D8%40Y%DF%B6%11%02%B7
  left=12
  peer_id=-SC0001-shipcode0001
  port=6881
  uploaded=0
```

## Implementation direction

- Reuse your decoder and `info` code for the torrent, the info hash and
  `length`, and for the tracker's body.
- Percent-encode with a small loop over the bytes; do not pass the info hash
  through a URL-encoding function that expects text.
- Use your standard HTTP client ([HTTP GET](ref:http-get "Send an HTTP GET request")),
  with a timeout of a few seconds. Make sure no proxy is used for
  `127.0.0.1`.
- Read the whole body as bytes before decoding it.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali1800e5:peers0:e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `info_hash=%2B...` where a `%20` was expected: you encoded a space as `+`.
- Extra or wrong bytes such as `%C3%BF` in `info_hash`: the hash went through a
  text string.
- `http tracker: no request`: your client failed before sending anything; look
  at its stderr.
- A parameter is missing or has another value: compare the sorted list in the
  report with the table above.
- The request reaches the tracker but you print nothing: check the status code
  and that you decode the body as bencode bytes.

## Acceptance criteria

- The announce carries the seven parameters with the expected values.
- Binary info hash bytes are percent-encoded correctly.
- Parameters are appended with `&` to an announce URL that already has a query.
- Unknown keys in the answer are ignored.
- A `failure reason` makes the command fail and appears in the error message.
- A status other than 200 makes the command fail.
- Invalid bencode or a missing `interval` makes the command fail.
