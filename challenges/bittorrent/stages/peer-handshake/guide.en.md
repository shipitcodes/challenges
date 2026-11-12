## Talking to a peer

You can now ask a tracker for peers. Peers speak the **peer wire protocol**
directly over TCP. Every connection starts with a fixed 68-byte **handshake**
in each direction: it says "I speak BitTorrent, I want this torrent, and this
is who I am". In this stage you add `bt handshake FILE.torrent IP:PORT`.

## The handshake

| Bytes | Field           | Value                                   |
| ----: | --------------- | --------------------------------------- |
|     1 | protocol length | 19 (0x13)                               |
|    19 | protocol        | `BitTorrent protocol`                   |
|     8 | reserved        | 8 zero bytes (yours); ignore the peer's |
|    20 | info hash       | the torrent's info hash                 |
|    20 | peer id         | yours: `-SC0001-shipcode0001`           |

In total, 1 + 19 + 8 + 20 + 20 = 68 bytes, defined in
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Peer protocol: handshake and messages").
Peers set reserved bits to announce extensions; your client sends zeros and
ignores the peer's bits.

```mermaid
---
title: Handshake
---
sequenceDiagram
  participant bt as bt handshake
  participant p as peer
  bt->>p: TCP connect
  bt->>p: 68 bytes: 19, BitTorrent protocol, reserved, info hash, peer id
  p-->>bt: 68 bytes with the same info hash and its own peer id
  Note over bt: prints peer id in hex and closes
```

## Contract

`bt handshake FILE.torrent IP:PORT`:

1. Reads the torrent (as in `bt info`) and connects over TCP to `IP:PORT`.
2. Sends its 68-byte handshake right away.
3. Reads **exactly** 68 bytes. Bytes may arrive in several fragments; keep
   reading until you have all of them. Anything the peer sends after the
   handshake belongs to the next messages and is not part of it.
4. Checks that the first byte is 19, the next 19 bytes are
   `BitTorrent protocol` and the info hash equals yours.
5. Prints `peer id: ` followed by the peer's 20-byte id in lowercase hex, then
   closes the connection.

Fail with `error:` and status 1 if the connection is refused, the peer closes
before 68 bytes, the protocol does not match (it is case-sensitive), or the info
hash differs. Wait at most **5 seconds** for the connection and for the peer's
bytes; a peer that stays silent longer has failed. The peer id is printed in hex
because it can contain any byte.

## Scripted peers

A `tcp` listener in the swarm script is a peer that follows a byte script:
`expect` reads exactly those bytes from your client and compares them; `send`
writes bytes; `sleep MS` pauses (useful to split a message into fragments);
`close` hangs up. `BYTES` mixes hex groups and `"ASCII text"`. When the script
ends, the peer stays connected until your client closes. In the report each
peer prints `script complete` or the first problem, with the script line, the
expected bytes and the bytes received, for example:

```text
tcp a: line 3: expected 13 426974... 0000000000000000 7b5e91..., received 13 426974... 0000000000000000 a1b2c3...
```

A `closed NAME` listener reserves a port and closes it, so connecting to it is
refused.

## Example

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
EOF
swarm start swarm.txt
bt handshake hello.torrent 127.0.0.1:$(swarm port a)
swarm stop
```

stdout:

```text
peer id: 2d5858303130302d6578616d706c653030303030
tcp a: script complete
```

`2d5858...` is the hex of the peer id `-XX0100-example00000`.

## Implementation direction

- Open the connection with a timeout ([TCP connection](ref:tcp-connect "Open a TCP connection with a timeout")).
- Build the 68 bytes in a byte buffer; the info hash is the 20 raw bytes, not
  its hex.
- Write a helper that reads exactly `n` bytes, looping until it has them or the
  connection ends ([read exactly n bytes](ref:read-full "Read a fixed number of bytes from a stream")).
  You will use it for every message from now on.
- Set a read timeout of 5 seconds ([read timeout](ref:read-timeout "Limit how long a read can wait")).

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
EOF
swarm start swarm.txt
bt handshake hello.torrent 127.0.0.1:$(swarm port a)
swarm stop
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- The report shows a mismatch in your handshake: compare the groups one by one
  (length, protocol, reserved, info hash, peer id).
- It works when the reply arrives at once but fails with fragments: a single
  `read` returned fewer than 68 bytes.
- The peer id is wrong when the peer sends more messages after the handshake:
  you read more than 68 bytes or dropped the start of the buffer.
- A hang until the test timeout: you are waiting for bytes without a timeout,
  or waiting for a reply before sending your own handshake.

## Acceptance criteria

- The handshakes are exchanged and the peer id is printed in hex.
- A binary peer id prints correctly in hex.
- A reply split into fragments is read completely.
- A peer with reserved bits set is accepted.
- Exactly 68 bytes are read even when more bytes follow.
- A peer of another torrent is rejected.
- A different protocol identifier is rejected.
- An incomplete reply fails.
- A refused connection fails, while a listening peer works.
