## The whole client, end to end

You have every part: the torrent, the announce, the peer list, the handshake
and verified pieces. In this stage you join them into the command a user
actually wants, `bt download FILE.torrent OUT`: ask the tracker for peers,
download every piece over one connection, check each piece's SHA-1 and write
the reconstructed file.

```mermaid
---
title: bt download with one peer
---
flowchart LR
  torrent[read torrent] --> announce[announce to tracker]
  announce --> connect[handshake, interested, unchoke]
  connect --> pieces[pieces 0, 1, 2, ... one at a time]
  pieces --> verify[SHA-1 of each piece]
  verify --> write[write OUT with exactly length bytes]
```

## Contract

`bt download FILE.torrent OUT`:

1. Reads the torrent and announces exactly once, as `bt peers` does (same
   parameters, same handling of the answer). If the peer list is empty, fail.
2. Connects to the peer, exchanges handshakes, sends `interested` and waits for
   `unchoke`, with the rules of the previous stages (availability, 5-second
   limit, choke handling).
3. Downloads the pieces in index order, **one piece at a time** on that
   connection: finish and verify a piece before requesting the first block of
   the next. Inside a piece, blocks are pipelined exactly as in `bt piece`.
4. When every piece is verified, writes `OUT` with exactly `length` bytes,
   replacing any existing file, closes the connection and prints:

```text
downloaded <length> bytes (pieces: <number of pieces>)
```

If anything fails (the tracker does not answer or refuses, there are no peers,
the peer disconnects, a piece fails verification and no other peer can supply
it), write `error: ...` to stderr, exit with status 1 and do not create `OUT`.
Keep pieces in memory or in a temporary file until the end; the files in the
tests are small.

In this stage every test lists a single peer that has every piece. The next
stage adds several peers, and the following one adds retries. The rules you
implement now (index order, one piece at a time per connection) are the base
of both.

## Example

33000 bytes of text in three pieces: 16384, 16384 and 232 bytes, each one a
single block. The tracker returns the port of peer `a` with `{port:a}`:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers6:" 7f000001 {port:a} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
```

stdout:

```text
downloaded 33000 bytes (pieces: 3)
http tracker: GET /announce
  compact=1
  downloaded=0
  info_hash=%05%96u%B8%9D%40%86%B1%D4%81%10%FFV%8F%97I%F4%0Bf%AB
  left=33000
  peer_id=-SC0001-shipcode0001
  port=6881
  uploaded=0
tcp a: script complete
out.bin: identical (33000 bytes)
```

## Implementation direction

- Refactor what you have into reusable parts: "announce and get peers",
  "connect and wait for unchoke", "download and verify piece N on this
  connection". `bt peers`, `bt handshake` and `bt piece` must keep working.
- Write the result in one go at the end, with exactly `length` bytes. Opening
  `OUT` for writing must truncate an existing, longer file.
- Close every connection before exiting: the scripted peers wait for you to
  close before reporting `script complete`.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers6:" 7f000001 {port:a} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
EOF
swarm start swarm.txt
i=0
while [ $i -lt 3000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi33000e4:name9:lines.txt12:piece lengthi16384e6:pieces60:\315\303}\203\217\270x\252\346\273\343\325R=u\013\346\245\3006\361\332J\332\277"\224\226\266\220<NFv\3077\270\006.\014S\275!\362\361\354\357\347&\326B\045V\330\350\273t\252 \241e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > t.torrent
bt download t.torrent out.bin
swarm stop
swarm cmp data.bin out.bin
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `out.bin: 49152 bytes, expected 32769`: you wrote whole pieces past the end
  or did not truncate an existing file.
- `out.bin: first difference at byte 16384`: piece 1 was written at the wrong
  offset or with another piece's data.
- `expected ... 00000001 ..., received ... 00000002 ...`: you skipped a piece or
  started the next one before the previous one was complete.
- `tcp a: extra bytes after the script`: you requested something the plan did
  not include, such as a piece twice.
- `out.bin` exists after a failure: write the file only when everything is
  verified.

## Acceptance criteria

- Every piece is downloaded from one peer and the file is identical.
- Pieces of several blocks are downloaded.
- A one-byte last piece produces a file of the exact length.
- A file smaller than one block is downloaded.
- A larger existing output file is replaced by the exact file.
- No peers in the tracker answer makes the command fail without `OUT`.
- A corrupt piece from the only peer makes the command fail without `OUT`.
- An unreachable tracker makes the command fail, while a reachable one works.
