## Tracker Request (Announce URL)

To discover peers sharing a torrent, BitTorrent clients send an HTTP GET request to the tracker. In this stage, you will construct the announce query string, correctly percent-encoding the binary `info_hash`.

### Mental Model: Binary Byte Percent-Encoding

The `info_hash` consists of 20 raw bytes. In query parameters, each byte must be formatted as uppercase hex percent-encoding (`%XX`):

- `info_hash`: Percent-encoded byte string.
- `peer_id`: Client peer ID.
- `port`: Client listening port.
- `uploaded=0`, `downloaded=0`
- `left`: Remaining bytes to download.
- `compact=1`: Request compact binary peer format.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "tracker-url"`, `base` URL, `infoHashHex`, `peerId`, `port`, and `left`. Construct the final query URL.

#### Input Format

```json
{
  "op": "tracker-url",
  "base": "http://tracker/announce",
  "infoHashHex": "000102",
  "peerId": "-SC0001-abcdefghijkl",
  "port": 6881,
  "left": 4
}
```

#### Output Format

```json
{
  "url": "http://tracker/announce?info_hash=%00%01%02&peer_id=-SC0001-abcdefghijkl&port=6881&uploaded=0&downloaded=0&left=4&compact=1"
}
```

### Step-by-Step Implementation Guide

1. **Encode info_hash**: Convert each 2-character hex slice to `%XX` in uppercase.
2. **Assemble query string**: Include `info_hash`, `peer_id`, `port`, `uploaded=0`, `downloaded=0`, `left`, and `compact=1`.
3. **Emit output**: Print JSON with full `url`.

### Acceptance Criteria

- ✅ Percent-encodes every byte of `infoHashHex`.
- ✅ Assembles all standard tracker query parameters.
