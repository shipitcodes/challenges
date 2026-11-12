## Many peers, one file

`bt download` already reconstructs a file from one peer. A swarm usually has
many peers, each with some of the pieces, and downloading from all of them at
the same time is what makes BitTorrent fast. In this stage `bt download`
connects to every peer the tracker returns, distributes the pieces among them
with a **deterministic** rule and downloads from all of them **in parallel**.

Real clients choose pieces dynamically (for example, rarest first). Here the
plan is fixed in advance, so the scripted peers can check every byte you send
and the result does not depend on timing.

## Contract

`bt download FILE.torrent OUT` keeps the previous stage's behavior and becomes:

1. **Announce** once. The peer list keeps the tracker's order without
   duplicates (a peer listed twice gets a single connection). This order is
   called the _tracker order_ below.
2. **Connect to every peer**, preferably at the same time: handshake,
   `interested`, then wait for `unchoke`. A peer that refuses the connection,
   answers a wrong handshake (another info hash), sends an invalid bitfield or
   `have`, closes, or stays silent for 5 seconds is **skipped**. The others are
   _ready_; what each one announced before its `unchoke` is its availability.
   If no peer is ready, fail.
3. **Plan**, once every peer is ready or skipped. For each piece, in index
   order: among the ready peers that have it, choose the one with the
   **fewest pieces assigned so far**; on a tie, the one that comes first in the
   tracker order. Append the piece to that peer's queue. If no ready peer has a
   piece, fail before sending any request.
4. **Download in parallel.** Each ready peer works through its own queue in
   order, one piece at a time, with the block window of `bt piece`. All peers
   work simultaneously. A peer with an empty queue stays connected without
   sending anything until the download ends.
5. When every piece is verified, write `OUT`, close every connection and print
   the same summary line as before.

Example of the plan with six pieces, peer `a` having pieces 0–2, `b` having 2–5
and `c` having 0 and 5 (tracker order `a`, `b`, `c`):

| Piece | Candidates (assigned so far) | Chosen |
| ----: | ---------------------------- | ------ |
|     0 | a (0), c (0)                 | a      |
|     1 | a (1)                        | a      |
|     2 | a (2), b (0)                 | b      |
|     3 | b (1)                        | b      |
|     4 | b (2)                        | b      |
|     5 | b (3), c (0)                 | c      |

Queues: `a` → 0, 1; `b` → 2, 3, 4; `c` → 5. With two peers that have
everything, pieces alternate: `a` gets 0, 2, 4… and `b` gets 1, 3, 5…

```mermaid
---
title: Plan first, then one worker per peer
---
flowchart TB
  announce[announce] --> conn[connect to every peer in parallel]
  conn --> ready{unchoked?}
  ready -->|no| skip[skip peer]
  ready -->|yes| plan[plan: fewest assigned, tie by tracker order]
  plan --> wa[worker a: queue a]
  plan --> wb[worker b: queue b]
  plan --> wc[worker c: queue c]
  wa --> done[all pieces verified: write OUT]
  wb --> done
  wc --> done
```

## Parallel means parallel

One test makes two peers wait for each other: peer `a` answers its first
request only after peer `b` has received its first request, and vice versa
(`mark` and `wait` in the swarm script). A client that finishes `a` before
starting `b` gets stuck, hits the 5-second limit and fails. Use one thread,
goroutine or task per peer ([concurrency](ref:threads "Run work concurrently")),
and protect the shared state (queues, assigned counts, finished pieces) with a
lock ([synchronization](ref:condition "Wait for a condition shared between threads")).

## Example

The same 33000-byte file as before, with two peers that have everything:
`a` gets pieces 0 and 2, `b` gets piece 1.

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-a0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-b0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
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

## Implementation direction

- Separate the phases: connect all peers and wait until each one is ready or
  skipped; compute the plan with a plain loop; then start the workers.
- The plan only depends on availability and tracker order, so you can print it
  to stderr while debugging and compare it with the table method above.
- A worker loop: take the first piece of its queue, download and verify it,
  store it, mark it done, repeat; when the queue is empty, wait until the whole
  download is finished. The main thread waits until every piece is done.
- Close all connections once, at the end. Leaving a skipped peer's socket open
  until exit is harmless; leaving it unread while waiting is fine too.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers12:" 7f000001 {port:a} 7f000001 {port:b} "e"
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-a0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000000 00000000 00004000   # request 0 0 16384
  send 00004009 07 00000000 00000000
  send-file data.bin 0 16384
  expect 0000000d 06 00000002 00000000 000000e8   # request 2 0 232
  send 000000f1 07 00000002 00000000
  send-file data.bin 32768 232
tcp b
  expect 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 059675b89d4086b1d48110ff568f9749f40b66ab "-XX0100-seeder-b0000"
  send 00000002 05 e0
  expect 00000001 02
  send 00000001 01
  expect 0000000d 06 00000001 00000000 00004000   # request 1 0 16384
  send 00004009 07 00000001 00000000
  send-file data.bin 16384 16384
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

- `tcp a: line N: timed out waiting for b-asked`: your client is not talking to
  both peers at the same time.
- A peer receives a request for a piece the table did not assign to it: check
  the tie-break (tracker order, not peer name or port) and that the count
  includes every assignment so far.
- `tcp a: unexpected connection`: you connected twice to a peer listed twice.
- `tcp c: extra bytes after the script` for a peer with no pieces: never send
  `request` to a peer that did not announce the piece.
- A hang at the end: a worker with an empty queue never wakes up when the
  download completes.

## Acceptance criteria

- Pieces alternate between two peers that have everything.
- Each piece goes to a peer that has it, by fewest assigned pieces.
- Ties are broken by the tracker order.
- Several peers are served at the same time.
- A peer that refuses the connection is skipped.
- A peer with another info hash is skipped.
- A peer listed twice gets a single connection.
- A peer without pieces receives no requests.
- If no peer has some piece, the command fails before any request and without
  `OUT`.
