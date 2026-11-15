## Reading the peer list

`bt peers` already announces itself and prints `interval`. Because it asks for
`compact=1`, the tracker returns `peers` as one binary string where every peer
takes **6 bytes**: 4 for the IPv4 address and 2 for the TCP port, in network
byte order (big-endian), as
[BEP 23](https://www.bittorrent.org/beps/bep_0023.html "Compact peer lists") specifies.
Now you decode that list.

| 6 bytes (hex)   | Address               |
| --------------- | --------------------- |
| `7f000001 1ae1` | `127.0.0.1:6881`      |
| `c0a8c801 c8d5` | `192.168.200.1:51413` |

The port is `first byte × 256 + second byte`: 0x1A × 256 + 0xE1 = 6881.

## Contract

`bt peers FILE.torrent` prints, after the two lines of the previous stage, one
line per peer as `a.b.c.d:port` in decimal:

```text
interval: <interval>
peers: <number of distinct peers>
<ip>:<port>
...
```

- Keep the tracker's order and drop repeated entries (same address and port),
  keeping the first one. `peers:` counts the peers you print.
- Fail with `error:` and status 1 if the length of `peers` is not a multiple of
  6, or if `peers` is not a byte string (some trackers send a list of
  dictionaries instead; this project only supports the compact form).
- An empty string is a valid empty list, as in the previous stage.

## Example

`c0a8c801c8d5` is 192.168.200.1:51413, and the third entry repeats the first:

```sh
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers18:" 7f0000011ae1 c0a8c801c8d5 7f0000011ae1 "e"
EOF
swarm start swarm.txt
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
url="http://127.0.0.1:$(swarm port tracker)/announce"
{ printf 'd8:announce%d:%s4:info' ${#url} "$url"; cat info.bin; printf 'e'; } > hello.torrent
bt peers hello.torrent
swarm stop
```

stdout:

```text
interval: 900
peers: 2
127.0.0.1:6881
192.168.200.1:51413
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

- Walk the string in steps of 6 bytes. Each octet is an unsigned byte; the port
  is a big-endian 16-bit value ([big-endian integers](ref:big-endian "Read big-endian integers from bytes")).
- Treat the string as bytes even when they look like text: a peer can be
  `101.58.49.58`, whose bytes are `e:1:`.
- Use a set of strings such as `ip:port` to drop duplicates while you keep a
  list for the order.

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
cat > swarm.txt <<'EOF'
http tracker
  reply 200 "d8:intervali900e5:peers18:" 7f0000011ae1 c0a8c801c8d5 7f0000011ae1 "e"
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

- Negative octets or ports such as `192.-88.-56.1` or `-14123`: signed bytes
  (Java) were widened without masking.
- Port 57626 instead of 6881: you read the port in little-endian order.
- Peers in another order: you sorted them or used an unordered set for output.
- Decoding fails with peers whose bytes contain `e` or `:`: the `peers` value
  was not read as a length-prefixed byte string.

## Acceptance criteria

- Two compact peers print as `ip:port`.
- Bytes above 127 in addresses and ports are unsigned.
- Repeated peers are dropped, keeping the first copy and the order.
- A peers string whose bytes look like bencode decodes correctly.
- Many peers keep the tracker's order.
- A length that is not a multiple of 6 is rejected.
- A non-compact (dictionary) peer list is rejected.
