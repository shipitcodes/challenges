## Messages after the handshake

After the handshake, both sides exchange **messages** over the same TCP
connection. TCP is a byte stream, not a sequence of packets: one `read` can
return half a message, or three messages and the start of a fourth. Every
message therefore starts with its own length. In this stage you add
`bt piece FILE.torrent IP:PORT INDEX OUT`, which downloads one piece that fits
in a single block (16 KiB or less) and writes it to `OUT`.

## Message format

```text
<length: 4 bytes, big-endian> <id: 1 byte> <payload: length - 1 bytes>
```

A length of 0 (four zero bytes) is a **keep-alive**: no id, no payload. These
are the messages of
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "Peer protocol: handshake and messages")
you need:

|  id | Name       | Payload                                  | Direction in this stage |
| --: | ---------- | ---------------------------------------- | ----------------------- |
|   0 | choke      | none                                     | peer → you              |
|   1 | unchoke    | none                                     | peer → you              |
|   2 | interested | none                                     | you → peer              |
|   4 | have       | piece index (4 bytes)                    | peer → you              |
|   5 | bitfield   | one bit per piece                        | peer → you              |
|   6 | request    | index, begin, length (4 bytes each)      | you → peer              |
|   7 | piece      | index, begin (4 bytes each), block bytes | peer → you              |

Other ids (3 not interested, 8 cancel, 9 port, 20 extension messages from
[BEP 10](https://www.bittorrent.org/beps/bep_0010.html "Extension protocol"), and any
unknown id) are read completely and ignored. All integers are unsigned
big-endian.

## Contract

`bt piece FILE.torrent IP:PORT INDEX OUT`:

1. Validates `INDEX`: a decimal integer from 0 to the number of pieces − 1.
   Otherwise fail **before connecting**.
2. Connects and exchanges handshakes as in `bt handshake`.
3. Sends `interested` (`00000001 02`) immediately after receiving a valid
   handshake, without waiting for any other message.
4. Reads messages until the peer sends `unchoke`. The peer may send `bitfield`,
   `have`, keep-alives or anything else before it, in any fragmentation.
5. Sends **one** `request`: index `INDEX`, begin 0, length equal to the piece
   size (the last piece can be shorter).
6. Reads messages until the `piece` message for that index and begin arrives,
   writes its block to `OUT` and prints `piece <INDEX>: <size> bytes`.

Your client sends nothing else: no keep-alives, no `have`, no `not interested`.
Fail with `error:` and status 1 if the peer closes or stays silent for 5
seconds before the block arrives; in that case do not create `OUT`.

The scripted peer checks each of your messages byte by byte, so the report
tells you exactly what you sent. The next two stages make the rules about
`choke`, availability and multi-block pieces precise.

## Example

This peer has the one 12-byte piece of `hello.txt`. It sends a bitfield and a
keep-alive before waiting for `interested`; `send-file` sends bytes from a file
of the scenario:

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
cat > swarm.txt <<'EOF'
tcp a
  expect 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-SC0001-shipcode0001"   # handshake
  send 13 "BitTorrent protocol" 0000000000000000 7b5e918f364908afab937ecdd84059dfb61102b7 "-XX0100-example00000"
  send 00000002 05 80   # bitfield: piece 0
  send 00000000            # keep-alive
  expect 00000001 02     # interested
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000015 07 00000000 00000000              # piece 0 0 + 12 bytes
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

`swarm cmp` compares two files after the swarm stops and prints `identical`,
the first differing byte, the sizes or `missing`.

## Implementation direction

- Build a "read one message" function on top of your "read exactly n bytes"
  helper: read 4 bytes, convert them to an unsigned length
  ([big-endian integers](ref:big-endian "Read big-endian integers from bytes")),
  then read that many bytes. Return a keep-alive for length 0.
- Keep a buffered reader per connection: the handshake reply and the first
  messages often arrive in one read.
- Build outgoing messages the same way: length, id, payload.
- Put a sanity limit on the length you accept (no message in this project is
  much larger than 16 KiB) so a corrupt prefix cannot make you allocate
  gigabytes.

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
  send 00000002 05 80   # bitfield: piece 0
  send 00000000            # keep-alive
  expect 00000001 02     # interested
  send 00000001 01       # unchoke
  expect 0000000d 06 00000000 00000000 0000000c   # request 0 0 12
  send 00000015 07 00000000 00000000              # piece 0 0 + 12 bytes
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

- `line N: expected 00000001 02, received nothing`: you did not send
  `interested`, or you waited for a bitfield or unchoke first.
- `extra bytes after the script`: you sent something the peer did not expect,
  such as a second request or a keep-alive.
- A hang with messages split across reads: your reader assumes one `read`
  returns one message.
- A wrong request length for the last piece: compute the size from `length`,
  not from `piece length`.
- `piece0.bin: missing`: you printed the result line but did not write `OUT`
  (or wrote it under another name).

## Acceptance criteria

- A one-block piece is downloaded and written exactly.
- The request for the last piece asks only for its real size.
- Keep-alives and unused messages, including extension messages, are ignored.
- Messages split at arbitrary bytes are reassembled.
- Several messages that arrive together are all processed.
- `interested` is sent even if `unchoke` arrives first.
- If the peer leaves before the block, the command fails and `OUT` is not
  created.
- An index outside the torrent fails without connecting, while a valid index
  works.
