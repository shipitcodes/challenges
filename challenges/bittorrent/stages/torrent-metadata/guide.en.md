## The `.torrent` file and its identity

Your decoder handles every bencode value. A `.torrent` file is one bencoded
dictionary: `announce` holds the tracker URL and `info` describes the file and
how it is split into pieces. In this stage you add `bt info FILE.torrent`, which
validates that metadata and computes the torrent's identity: the **info hash**.

## Mental model

A single-file torrent looks like this (shown with `bt decode`, binary bytes
shortened):

```text
{"announce": "http://tracker.example/announce",
 "info": {"length": 40000, "name": "notes.txt", "piece length": 16384, "pieces": "\xb4Y..."}}
```

- `length`: the file size in bytes.
- `piece length`: the file is cut into pieces of this many bytes; the last piece
  takes whatever remains.
- `pieces`: one 20-byte SHA-1 hash per piece, concatenated. It is binary, not
  hex text.

With `length` 40000 and `piece length` 16384 there are three pieces of 16384,
16384 and 7232 bytes. In general:

$$
\text{pieces} = \left\lceil \frac{\text{length}}{\text{piece length}} \right\rceil
$$

The **info hash** is the SHA-1 of the bencoded `info` value exactly as its bytes
appear in the file, from its `d` to its matching `e`. Trackers and peers use
those 20 bytes to know that you mean the same torrent. Any change inside `info`
(even a key your client never reads, such as `private` or `source`) produces a
different info hash, and keys before or after `info` in the file do not take
part. See [BEP 3](https://www.bittorrent.org/beps/bep_0003.html "The original BitTorrent specification: metainfo files and the info hash")
and [SHA-1](https://www.rfc-editor.org/rfc/rfc3174 "The 160-bit hash used for the info hash and for every piece").

## Contract

`bt info FILE.torrent` reads the file as bytes, decodes it with your strict
decoder and prints:

```text
announce: <announce>
name: <name>
length: <length>
piece length: <piece length>
info hash: <40 lowercase hex digits>
pieces: <number of pieces>
  <index> <size> <SHA-1 of that piece, 40 lowercase hex digits>
```

There is one indented line per piece, starting at index 0, with two spaces
before the index and single spaces between fields. `announce` and `name` are
printed as their raw bytes, without escapes, and every line ends with a newline.

Fail with `error:` and status 1 when:

- the file does not decode, or the top level is not a dictionary;
- `announce` is missing or not a string, or `info` is missing or not a
  dictionary;
- `info` contains `files`: multi-file torrents are not supported in this
  project;
- `name` is not a string, `piece length` or `length` is not an integer greater
  than 0, or `pieces` is not a string whose length is a multiple of 20;
- the number of hashes differs from the formula above.

## Example

The scenario writes the `info` dictionary to `info.bin` first and then wraps it
in a torrent. That way you can see exactly which bytes the info hash covers:
the SHA-1 of `info.bin` itself.

```sh
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
bt info hello.torrent
```

stdout:

```text
announce: http://tracker.example/announce
name: hello.txt
length: 12
piece length: 16384
info hash: 7b5e918f364908afab937ecdd84059dfb61102b7
pieces: 1
  0 12 22596363b3de40b06f981fb85d82312e8c0ed511
```

## Implementation direction

- Make your decoder remember where each value starts and ends in the input, or
  at least where the value of the top-level `info` key does. Then hash that
  slice of the original bytes ([SHA-1](ref:sha1 "SHA-1 in the standard library")).
  Re-encoding the decoded dictionary also works with a strict decoder, but
  slicing is simpler and cannot change a byte.
- Read the file as bytes ([read a file](ref:read-file-bytes "Read a whole file as bytes")).
- Compute each piece size from `length` and `piece length`; only the last one
  can be shorter.
- Write `announce` and `name` as bytes. In Java, `System.out.print(String)`
  encodes text; write the original bytes instead
  ([write bytes to stdout](ref:write-stdout-bytes "Write raw bytes to standard output")).

## Test locally

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
printf 'hello world\n' > hello.txt
printf 'd6:lengthi12e4:name9:hello.txt12:piece lengthi16384e6:pieces20:"Ycc\263\336@\260o\230\037\270]\2021.\214\016\325\021e' > info.bin
{ printf 'd8:announce31:http://tracker.example/announce4:info'; cat info.bin; printf 'e'; } > hello.torrent
bt info hello.torrent
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- Wrong info hash only when the torrent has extra keys: you rebuilt `info` from
  the fields you know instead of hashing its exact bytes.
- Wrong info hash when keys follow `info`: your slice does not end at the `e`
  that closes `info`.
- Wrong hashes or a decoding error with a binary `pieces`: somewhere the file
  was converted to text.
- `name: caf?.txt` or similar: the name was decoded and re-encoded instead of
  being written as bytes.
- The last piece size is wrong when the length is an exact multiple: the last
  piece is then a full piece.

## Acceptance criteria

- A one-piece torrent prints its metadata, info hash and piece line.
- The last piece takes the rest of the file.
- When the length is a multiple of the piece length, every piece is full.
- Keys inside `info` that the client does not use still change the info hash.
- The info hash is exact even when keys follow `info` in the file.
- `pieces` bytes that look like bencode delimiters and a UTF-8 name are handled
  as bytes.
- A `pieces` string that is not a multiple of 20 bytes is rejected, while a
  valid torrent is accepted.
- A hash count that does not match the length is rejected.
- A piece length of 0 is rejected.
- A multi-file torrent is rejected.
- Torrents without `info` or without `announce` are rejected.
