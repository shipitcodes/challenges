## A BitTorrent client starts with bytes

Over twelve stages you will build `bt`, a BitTorrent client that reads a
`.torrent` file, asks a tracker for peers, talks to those peers over TCP and
downloads a file that it verifies piece by piece. Everything BitTorrent stores
or exchanges as metadata —the `.torrent` file and the tracker's answers— uses
one serialization format: **bencode**. You start by decoding its two scalar
types: integers and byte strings.

## How your program runs

This first contract stays the same for the whole project:

- Each test is a **scenario**: a small POSIX `sh` script. The harness
  (`harness/run.sh`, already in your starter) runs it with `sh -e` in an empty
  temporary directory, with your program on the `PATH` as `bt`, `LC_ALL=C`,
  `TZ=UTC` and a temporary `HOME`. Do not modify the harness.
- The test compares the scenario's **complete stdout** byte by byte and its
  exit status; error tests also check that stderr contains `error:`.
- **Errors:** when a command fails, write a message starting with `error:` to
  stderr, write **nothing** to stdout and exit with status 1. Scenarios record
  the failure with `bt ... || echo "exit=$?"`, so a correct client prints only
  `exit=1` on stdout for that line.
- Use only your language's standard library. Bencode libraries are not
  allowed: the decoder is what you are building.
- Your starter compiles, but every command answers
  `error: implementa el comando ...` with status 1, so this stage's tests fail
  until you implement `bt decode`. That is expected.
- `shipcode test` runs the current stage and every earlier stage in the cloud;
  `shipcode submit` records the stage once it passes. Your README lists the
  exact build command for your language.

## The `bt decode` command

`bt decode` reads **all of stdin as bytes**, decodes exactly one bencode value
and prints its representation followed by a newline. In this stage the value is
an integer or a byte string; lists and dictionaries arrive in the next stage.

| Encoding        | Meaning                                  | `bt decode` prints |
| --------------- | ---------------------------------------- | ------------------ |
| `i42e`          | integer 42                               | `42`               |
| `i-42e`         | integer −42                              | `-42`              |
| `4:spam`        | 4-byte string                            | `"spam"`           |
| `0:`            | empty string                             | `""`               |
| `5:caf\303\251` | 5 bytes: `c a f` plus the two bytes of é | `"caf\xc3\xa9"`    |

An **integer** is `i`, an optional `-`, decimal digits and `e`. A **byte
string** is its length in decimal, a colon and exactly that many bytes. The
length counts bytes, never characters: `é` is two bytes in
[UTF-8](https://www.rfc-editor.org/rfc/rfc3629 "UTF-8 encodes each character as 1 to 4 bytes"),
so `café` is `5:`. Bencode is defined in
[BEP 3](https://www.bittorrent.org/beps/bep_0003.html "The original BitTorrent specification, including bencode").

## Only the canonical form

Your decoder is strict: every value has exactly one valid encoding. This is
what makes the info hash of later stages well defined, because it is computed
over the exact bytes of the file. Reject (with `error:` and status 1):

- integers without digits (`ie`, `i-e`), without the final `e` (`i42`), or with
  anything other than digits after the optional sign (`i1.5e`);
- leading zeros (`i03e`, `i00e`) and negative zero (`i-0e`); `i0e` is valid;
- integers outside the signed 64-bit range, from −9223372036854775808 to
  9223372036854775807 inclusive;
- string lengths with a leading zero (`04:spam`; `0:` is valid), lengths not
  followed by `:` (`4spam`), and strings with fewer bytes left than their length
  (`5:spam`, `3:`);
- empty input, bytes left over after the value (`i1ei2e`, `4:spamx`) and any
  first byte that does not start a value (`x`).

## Output format

- An integer prints in decimal, with `-` when negative.
- A byte string prints between double quotes. Each byte from 0x20 to 0x7E is
  written as its ASCII character, except `"` → `\"` and `\` → `\\`. Every other
  byte is written as `\x` followed by two **lowercase** hex digits. A newline
  byte becomes `\x0a`, byte 0xFF becomes `\xff`.

This display is deliberately unambiguous: you can tell exactly which bytes a
string contains, even when they are not text. The `pieces` string of a
`.torrent` is binary, so you will rely on it soon.

## Example

The scenario writes bytes with `printf` (octal escapes such as `\303` write a
single byte) and pipes them into your client:

```sh
printf 'i-42e' | bt decode
printf '4:spam' | bt decode
printf '5:caf\303\251' | bt decode
printf '6:\000\377"\\ok' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
```

stdout:

```text
-42
"spam"
"caf\xc3\xa9"
"\x00\xff\"\\ok"
exit=1
```

The last line fails on purpose: `i03e` is not canonical. Your client prints its
`error: ...` on stderr and the scenario prints `exit=1`.

## Bytes, not characters

This is the most common trap of the whole project. If you read stdin as text,
your language decodes it as UTF-8 (or rejects it), and lengths stop matching:
`5:caf\303\251` has five bytes but four characters. Read raw bytes from the
start ([read stdin as bytes](ref:read-stdin-bytes "Read all of stdin into a byte array")) and
keep them as bytes until you print. In Java, `byte` is signed: 0xFF reads as −1,
so convert with [`Byte.toUnsignedInt`](ref:byte-type "How each language represents a byte")
before comparing or formatting.

## Implementation direction

- Keep the input in one byte array and a position. Write one function that
  decodes the value starting at a position and returns the value plus the
  position just after it; the next stage reuses it recursively.
- For an integer, find the `e`, check the characters yourself (optional `-`,
  then digits, canonical) and only then convert. Do not let a library parser
  decide what is valid: many accept `+5`, spaces or leading zeros. Use a 64-bit
  conversion that reports overflow ([64-bit parsing](ref:parse-int64 "Convert decimal text to a 64-bit integer")).
- For a string, read the digits up to `:`, check the canonical length, then
  check that enough bytes remain before slicing.
- After decoding, the position must equal the input length.
- Keep the printer separate from the decoder, and build the whole output before
  writing it so that an error leaves stdout empty.

## Test locally

Build with the `build` command from `shipcode.yml` (see your README), save the
scenario to a file and run it through the harness:

```sh
cat > /tmp/scenario.sh <<'SCENARIO'
printf 'i-42e' | bt decode
printf '4:spam' | bt decode
printf '5:caf\303\251' | bt decode
printf '6:\000\377"\\ok' | bt decode
printf 'i03e' | bt decode || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/scenario.sh
```

## Debugging

- `"café"` or a length error with UTF-8 input: you are reading text instead of
  bytes.
- `\x-3d` or wrong hex digits: a signed byte reached the formatter (Java).
- Uppercase hex (`\xFF`): the format requires lowercase.
- Extra lines before `exit=1`: you printed part of the result before the error
  was detected.
- An error case exits 0: your integer parser accepted `+`, spaces or leading
  zeros, or you stopped reading before the end of the input.

## Acceptance criteria

- `i42e` prints `42`.
- `i-42e` and `i0e` print `-42` and `0`.
- The signed 64-bit limits decode exactly.
- Integers just outside 64 bits are rejected, while the minimum is accepted.
- `i03e`, `i-0e` and `i00e` are rejected; `i0e` is accepted.
- Integers without digits or without `e` are rejected.
- ASCII strings, including the empty string, print between quotes.
- A UTF-8 string's length counts bytes.
- Binary bytes, quotes and backslashes print escaped.
- Strings shorter than their length or without a colon are rejected.
- A length with a leading zero is rejected.
- Trailing bytes, empty input and an unknown first byte are rejected.
