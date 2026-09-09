## Peer Handshake

Upon opening a TCP connection to a peer, both sides immediately exchange a fixed **68-byte Handshake**.

### Mental Model: Handshake Structure

Composed of five fields:

1. **Protocol length (1 byte)**: Integer `19` (`0x13`).
2. **Protocol identifier (19 bytes)**: `"BitTorrent protocol"`.
3. **Reserved bytes (8 bytes)**: Flags for protocol extensions.
4. **Info Hash (20 bytes)**: Torrent SHA-1 hash.
5. **Peer ID (20 bytes)**: Client identity.
   Total fixed length: $1 + 19 + 8 + 20 + 20 = 68$ bytes.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "handshake-fields"` and handshake parts. Validate fields and report total `length` and `protocolLength`.

#### Input Format

```json
{
  "op": "handshake-fields",
  "protocol": "BitTorrent protocol",
  "reservedHex": "0000000000000000",
  "infoHashHex": "0000000000000000000000000000000000000000",
  "peerId": "-SC0001-abcdefghijkl"
}
```

#### Output Format

```json
{
  "length": 68,
  "protocolLength": 19
}
```

### Step-by-Step Implementation Guide

1. **Validate fields**: Verify string lengths and hex character counts.
2. **Compute lengths**: Total length must be 68, protocol length 19.
3. **Emit output**: Print JSON object to stdout.

### Acceptance Criteria

- ✅ Validates the 68-byte BitTorrent handshake contract.
