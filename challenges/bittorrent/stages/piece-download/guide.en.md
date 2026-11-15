## Pieces bigger than a block

Real torrents use pieces of 256 KiB or more, but peers only answer requests of
up to **16 KiB** (16384 bytes): a piece is downloaded as a series of **blocks**.
Waiting for each block before asking for the next one wastes a round trip per
block, so clients keep several requests **in flight** (pipelining). In this
stage `bt piece` downloads pieces of any size with five requests in flight,
recovers from a `choke` in the middle and verifies the SHA-1 of the piece before
accepting it.

## Blocks and the request window

- Block `k` of a piece starts at `begin = k × 16384` and is 16384 bytes long,
  except the last block of the piece, which takes the remainder. A 131072-byte
  piece has 8 blocks; a 22528-byte piece has blocks of 16384 and 6144 bytes.
- Keep **at most 5** requests in flight. Whenever you can send a request, send
  the one for the **lowest-offset block** that you have neither received nor
  requested.
- Refill the window right after you process each `piece` message, before you
  read the next message, and right after an `unchoke`.

```mermaid
---
title: Five requests in flight for an 8-block piece
---
sequenceDiagram
  participant bt as bt piece
  participant p as peer
  bt->>p: request blocks 0, 1, 2, 3, 4
  p-->>bt: block 0
  bt->>p: request block 5
  p-->>bt: block 1
  bt->>p: request block 6
  p-->>bt: blocks 2 to 7 as they come
  Note over bt: all 8 blocks in, SHA-1 checked, OUT written
```

## Contract

Everything from the previous stages still applies. In addition:

- Each `piece` message carries index, begin and block bytes. Accept it only if
  the index is the piece you are downloading and `begin` is a block you
  requested and have not received; copy the block to `begin`. Ignore any other
  `piece` message (another index, a begin you did not request, a block you
  already have). Blocks can arrive in any order.
- A block of the right `begin` but a length different from the one you
  requested is a protocol error: fail.
- On `choke`, every request in flight is dropped. After the next `unchoke`,
  request again from the lowest missing block, up to 5 at a time.
- When every block is in, compute the SHA-1 of the whole piece and compare it
  with its 20 bytes in `pieces`. If it differs, fail with `error:` and do not
  create `OUT`. Write `OUT` only after the piece is verified.

Your request sequence is fully determined by the arrivals, so the scripted
peers can check it byte by byte. The tests use pieces of 131072 bytes (8
blocks), whose last piece is 22528 bytes (2 blocks).

## Example

A torrent of 132000 bytes made of text lines, with 131072-byte pieces. The peer
expects the five first requests together and then one new request after each
of the first three blocks:

```sh
i=0
while [ $i -lt 12000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi132000e4:name9:lines.txt12:piece lengthi131072e6:pieces40:<\353\014\374\303/\343\036+X\347\234\232=\237{j\311\232\350\356\324o\311\237#43\214\037\301a\213\320\300\220\212II$e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > t.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-XX0100-example00000"
  send 00000002 05 c0
  expect 00000001 02
  send 00000001 01
  # five requests in flight
  expect 0000000d 06 00000000 00000000 00004000  0000000d 06 00000000 00004000 00004000  0000000d 06 00000000 00008000 00004000  0000000d 06 00000000 0000c000 00004000  0000000d 06 00000000 00010000 00004000
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000000 00014000 00004000   # block 0 arrived: request block 5
  send 00004009 07 00000000 00004000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00018000 00004000
  send 00004009 07 00000000 00008000
  send-file data.bin 32768 16384
  expect 0000000d 06 00000000 0001c000 00004000
  send 00004009 07 00000000 0000c000
  send-file data.bin 49152 16384
  send 00004009 07 00000000 00010000
  send-file data.bin 65536 16384
  send 00004009 07 00000000 00014000
  send-file data.bin 81920 16384
  send 00004009 07 00000000 00018000
  send-file data.bin 98304 16384
  send 00004009 07 00000000 0001c000
  send-file data.bin 114688 16384
EOF
swarm start swarm.txt
bt piece t.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
dd if=data.bin of=want0.bin bs=131072 count=1 2>/dev/null
swarm cmp want0.bin piece0.bin
```

stdout:

```text
piece 0: 131072 bytes
tcp a: script complete
piece0.bin: identical (131072 bytes)
```

## Implementation direction

- Per piece keep: the buffer, which blocks you received, and which are in
  flight. A small set or array of booleans for each is enough.
- Structure the loop as: send requests until the window is full (if
  unchoked), read one message, update the state, repeat until every block is
  in.
- Use your torrent's piece size to know the last block's length; never request
  past the end of the piece.
- Verify with [SHA-1](ref:sha1 "SHA-1 in the standard library") over the assembled
  bytes, not over a text conversion.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
i=0
while [ $i -lt 12000 ]; do printf 'line %05d\n' $i; i=$((i+1)); done > data.bin
printf 'd6:lengthi132000e4:name9:lines.txt12:piece lengthi131072e6:pieces40:<\353\014\374\303/\343\036+X\347\234\232=\237{j\311\232\350\356\324o\311\237#43\214\037\301a\213\320\300\220\212II$e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > t.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 c9dcd603a1b8e4873403a8641d1fa51ed1bbb38b "-XX0100-example00000"
  send 00000002 05 c0
  expect 00000001 02
  send 00000001 01
  # five requests in flight
  expect 0000000d 06 00000000 00000000 00004000  0000000d 06 00000000 00004000 00004000  0000000d 06 00000000 00008000 00004000  0000000d 06 00000000 0000c000 00004000  0000000d 06 00000000 00010000 00004000
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000000 00014000 00004000   # block 0 arrived: request block 5
  send 00004009 07 00000000 00004000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00018000 00004000
  send 00004009 07 00000000 00008000
  send-file data.bin 32768 16384
  expect 0000000d 06 00000000 0001c000 00004000
  send 00004009 07 00000000 0000c000
  send-file data.bin 49152 16384
  send 00004009 07 00000000 00010000
  send-file data.bin 65536 16384
  send 00004009 07 00000000 00014000
  send-file data.bin 81920 16384
  send 00004009 07 00000000 00018000
  send-file data.bin 98304 16384
  send 00004009 07 00000000 0001c000
  send-file data.bin 114688 16384
EOF
swarm start swarm.txt
bt piece t.torrent 127.0.0.1:$(swarm port a) 0 piece0.bin
swarm stop
dd if=data.bin of=want0.bin bs=131072 count=1 2>/dev/null
swarm cmp want0.bin piece0.bin
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `line N: no data for 10 seconds (expected ... 00014000 ...)`: you did not
  refill the window after a block, or you waited for all five answers first.
- `expected ... 00008000 ... received ... 00014000 ...`: you request blocks in
  arrival order instead of the lowest missing block.
- After a `choke`, the expected requests do not match: you kept the dropped
  requests as pending or skipped blocks that never arrived.
- `first difference at byte 16384`: blocks are written at the wrong offset.
- The corrupt piece is accepted: you compare the hash with the wrong piece's
  20 bytes, or compare hex with raw bytes.

## Acceptance criteria

- Five requests stay in flight and the window refills after each block.
- The last block of the last piece asks only for the remaining bytes.
- Blocks arriving out of order are placed by their offset.
- After a `choke`, the missing blocks are requested again from the lowest one.
- Blocks that were not requested are ignored.
- A piece whose SHA-1 does not match fails and `OUT` is not created.
- A block whose length differs from the request fails.
