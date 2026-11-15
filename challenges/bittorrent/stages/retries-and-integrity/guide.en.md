## When a peer lies, leaves or stalls

Your client downloads from several peers in parallel, but it still trusts all
of them. In a real swarm some peers send corrupt data, disconnect halfway or
simply stop answering. The SHA-1 of each piece tells you when data is wrong; in
this stage `bt download` drops the peer responsible and gives its unfinished
work to the others, so the file still arrives complete and verified.

## Contract

`bt download` keeps the plan and the parallel workers of the previous stage. A
peer **fails** while it is downloading a piece when:

- the piece's SHA-1 does not match (the peer lied);
- the connection closes, or a block has the wrong length or any other protocol
  error happens;
- you are waiting for something from that peer (the unchoke, or blocks you
  requested) and **5 seconds** pass without a single byte.

When a peer fails:

1. Close its connection and never use it again for this download.
2. Take its **unfinished pieces**, the one in progress and every one still in
   its queue, and sort them by index. Bytes already received for the piece in
   progress are discarded.
3. Reassign each of them, in that order, with the same rule as the plan: among
   the peers that have not failed and have the piece, the one with the fewest
   pieces assigned so far, ties broken by tracker order. The count includes
   every piece ever assigned to a peer, completed ones and reassigned ones
   included. Append the piece to the end of that peer's queue.
4. If no remaining peer has one of those pieces, the download fails right away:
   print `error: ...`, exit with status 1 and do not create `OUT`.

A peer whose queue is empty is **idle**, not waiting for anything: it must not
time out while it waits for reassigned work or for the end of the download.

```mermaid
---
title: A peer fails while downloading
---
flowchart LR
  fail[piece fails: bad SHA-1, closed, 5 s silence] --> drop[close peer, never reuse]
  drop --> pending[current and queued pieces, by index]
  pending --> pick{a remaining peer has it?}
  pick -->|yes| append[fewest assigned, tie by tracker order: append to its queue]
  pick -->|no| abort[fail: error, status 1, no OUT]
```

With two peers that have everything, `a` gets pieces 0, 2, 4 and `b` gets 1, 3, 5. If `a` sends a corrupt piece 0, pieces 0, 2 and 4 go to `b`, whose queue
becomes 1, 3, 5, 0, 2, 4. The result does not depend on how fast each peer is:
reassigned pieces always go to the end of a queue.

## Example

Peer `a` lies about piece 0 (it sends the right number of bytes from the wrong
offset). Its pieces 0 and 2 move to `b`, which serves 1, then 0, then 2:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-liar00000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 11 16384
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-honest000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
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
tcp b: script complete
out.bin: identical (33000 bytes)
```

On stderr your client may print any diagnostics you like (for example, which
peer failed and why); the tests only check stdout, the status and the report.

## Implementation direction

- Make "download and verify one piece" return an error instead of exiting, so
  the worker can report the failure to the shared state.
- Do the whole reassignment under the same lock that protects the queues and
  counts, then wake up the idle workers.
- Apply the 5-second limit to each read while you wait for an answer; do not
  read from idle connections.
- Decide the end of the download in one place: either every piece is verified,
  or some piece has no peer left.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-liar00000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 11 16384
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-honest000000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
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

- `tcp a: extra bytes after the script` after a corrupt piece: you kept asking
  the failed peer, or retried the piece on the same peer.
- `tcp b: line N: expected ... 00000002 ..., received ... 00000000 ...`: the
  reassigned pieces were not appended to the end of the queue, or not in index
  order.
- A test takes several seconds and then a healthy peer fails: an idle
  connection hit your 5-second limit.
- `out.bin: first difference at byte 0`: the corrupt piece was written to the
  file; verify before storing.
- The failure test hangs: when a piece has no peer left, wake up the workers
  and end the download.

## Acceptance criteria

- A corrupt piece is downloaded again from another peer and the file is
  identical.
- The work of a peer that disconnects mid-piece is reassigned.
- Reassigned pieces are spread over the remaining peers by fewest assigned and
  tracker order.
- A peer silent for 5 seconds is dropped and its work reassigned.
- A peer that already failed is never used again, even after a second failure.
- If no other peer has the corrupt piece, the command fails without `OUT`.
