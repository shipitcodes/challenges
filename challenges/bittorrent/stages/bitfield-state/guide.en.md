## Who has what, and when you may ask

`bt piece` already frames messages and downloads a one-block piece. Two pieces
of connection state decide **whether** you may request it:

- **Choke.** Every connection starts _choked_: the peer will not answer
  requests. `unchoke` lets you request; `choke` takes that back and discards
  every request the peer has not answered yet.
- **Availability.** `bitfield` says which pieces the peer has; `have` adds one
  piece. You only request pieces the peer announced.

In this stage `bt piece` follows both rules and rejects invalid availability
messages.

## The bitfield

The payload has one bit per piece, most significant bit first: bit 0x80 of the
first byte is piece 0, 0x40 is piece 1, and so on; the second byte starts at
piece 8. With 3 pieces, `e0` (1110 0000) means "pieces 0, 1 and 2" and `80`
means "only piece 0". The payload must be exactly ⌈pieces / 8⌉ bytes long and
the unused bits at the end (the _spare bits_) must be 0. A peer that has
nothing may skip the bitfield and send only `have` messages, or nothing.

## Contract

`bt piece` keeps everything from the previous stage, plus:

1. Availability starts empty. `bitfield` marks its pieces; `have N` marks piece
   `N`. Fail with `error:` if a bitfield has the wrong length, sets a spare
   bit, or a `have` names a piece that does not exist.
2. Never send `request` while choked. When `unchoke` arrives, decide: if the
   peer announced the piece, request it; if not, fail with `error:` without
   sending any request, and do not create `OUT`.
3. If `choke` arrives while your request is pending, the request is dropped:
   do not expect an answer to it, wait for the next `unchoke` and send the same
   request again.

| Event                     | Choked?   | What your client does                    |
| ------------------------- | --------- | ---------------------------------------- |
| connection opened         | yes       | sends handshake, then `interested`       |
| `bitfield` / `have`       | unchanged | updates availability                     |
| `unchoke`                 | no        | requests the piece (or fails if missing) |
| `choke` with request open | yes       | forgets the request and waits            |
| `unchoke` again           | no        | sends the request again                  |

```mermaid
---
title: Choke state of one connection
---
stateDiagram-v2
  [*] --> Choked
  Choked --> Unchoked: unchoke
  Unchoked --> Choked: choke (pending requests dropped)
  Unchoked --> Unchoked: request and receive blocks
```

The scripted peers use `quiet MS`: the peer waits that long and reports a
failure if your client sends anything meanwhile. That is how the tests check
that you do not request while choked.

## Example

The peer announces piece 0 only with `have`, unchokes, chokes again right
after your request and unchokes once more:

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000005 04 00000000   # have 0 (no bitfield)
  expect 00000001 02     # interested
  quiet 300                   # no request while choked
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000001 00       # choke: the request is dropped
  quiet 300
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # the same request again
  send 00000015 07 00000000 00000000
  send-file hello.txt 0 12
EOF
swarm start swarm.txt
bt piece hello.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
swarm cmp hello.txt piece0.bin
```

stdout:

```text
piece 0: 12 bytes
tcp a: script complete
piece0.bin: identical (12 bytes)
```

## Implementation direction

- Keep per-connection state: a boolean `choked` (initially true) and a boolean
  per piece.
- Handle state messages in one place that you can call while waiting for
  `unchoke` and while waiting for blocks.
- Compute the expected bitfield length from the number of pieces and check the
  spare bits with a mask on the last byte.
- Treat the moment `unchoke` arrives as the decision point; later `have`
  messages do not change that decision.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000005 04 00000000   # have 0 (no bitfield)
  expect 00000001 02     # interested
  quiet 300                   # no request while choked
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000001 00       # choke: the request is dropped
  quiet 300
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # the same request again
  send 00000015 07 00000000 00000000
  send-file hello.txt 0 12
EOF
swarm start swarm.txt
bt piece hello.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
swarm cmp hello.txt piece0.bin
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `expected silence, received 0000000d 06...`: you sent a request while
  choked.
- `line N: no data for 10 seconds` after a `choke`: you did not send the
  request again after `unchoke`.
- A request for a piece the peer lacks shows up as `extra bytes after the
script`: check availability at the `unchoke`.
- A valid piece announced only by `have` is rejected: availability must also
  come from `have`, not only from the bitfield.
- Bit order reversed (piece 0 read from bit 0x01): the first piece is the
  most significant bit.

## Acceptance criteria

- No request is sent while choked.
- After `choke` and `unchoke`, the pending request is sent again.
- A `have` message adds a piece to the bitfield.
- A peer that only sends `have` messages works.
- A missing piece fails without any request and without `OUT`.
- A bitfield with spare bits set is rejected.
- A bitfield of the wrong length is rejected.
- A `have` for a piece that does not exist is rejected.
