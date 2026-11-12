## From words to bytes

You already have a session that answers `put`, `get` and `delete` with simple words. Now make the protocol exact: values with spaces, empty values, binary bytes, and malformed lines that answer an error **without ending the session**. Every later stage relies on this parser, and the tests from now on send tricky bytes on purpose.

## The line grammar

The session reads stdin as a sequence of bytes:

- A line is every byte up to the next `\n` (the `\n` is not part of the line). If the input ends without a final `\n`, the remaining bytes still form one last line.
- An **empty line** (zero bytes) is ignored: no response at all.
- The **command** is every byte up to the first space, or the whole line if there is no space. Command names are case-sensitive and must start the line: `PUT`, `Get` and ` get a` (with a leading space) are unknown commands.
- Separators are **exactly one space** (byte `0x20`). There is no trimming and no special handling of tabs or `\r`: those bytes belong to the key or value.

Argument rules per command (`␠` marks one space):

```text
put␠<key>␠<value>   key: 1+ bytes, no space. value: all remaining bytes,
                    possibly empty, spaces included.
get␠<key>           exactly one key: 1+ bytes, no space.
delete␠<key>        exactly one key: 1+ bytes, no space.
```

So `put greeting hello big  world` stores the value `hello big  world` (both inner spaces kept), and `put empty␠` (a trailing space) stores an **empty value**, which is not the same as a missing key:

```sh
printf 'put empty \nget empty\nget other\n' | kv data
```

```text
ok
value
not_found
```

The second line is `value` followed by one space and zero value bytes.

## Errors inside the session

A malformed command gets one response line and the session continues with the next line. The command has no effect.

- `error unknown command`: the command name is not one the engine knows.
- `error bad arguments`: a known command with the wrong arguments. Examples: `put a` (no space after the key, so no value), `put` alone, `put  a b` (empty key), `get`, `get a b`, `get␠` (empty key), `delete`, `delete a b`.

```sh
kv data <<'EOF'
hello world
put a 1
get a
EOF
```

```text
error unknown command
ok
value 1
```

Later stages add the commands `memtable`, `tables`, `scan` and `stat`. Until you implement them they are simply unknown commands; the tests never depend on that.

## Fatal usage error

`kv` must receive **exactly one** argument, the data directory. Otherwise print `error: usage: kv <dir>` to stderr, print nothing to stdout and exit with code 1, without reading commands. A scenario checks it like this:

```sh
kv </dev/null || echo "exit=$?"
kv data extra </dev/null || echo "exit=$?"
```

```text
exit=1
exit=1
```

## Bytes, not characters

Keys and values are byte strings. UTF-8 text is just bytes (`café` is 5 bytes), and the tests also send bytes such as `\001` and `\377`, which are not valid UTF-8. A scenario writes them with [printf octal escapes](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/printf.html "printf turns \\ddd into the byte with that octal value") and translates the response with `tr` so that the expected output stays readable:

```sh
printf 'put k\001\377 v\011x\177y\nget k\001\377\n' | kv data | tr '\001\011\177\377' '1TDF'
```

```text
ok
value vTxDy
```

## Implementation direction

- Split the line at the **first** space to get the command, and keep the rest as raw bytes. [Splitting at the first separator](ref:split-bytes "Finds the first occurrence of a byte and splits around it") is one call: `bytes.Cut` in Go, `iter().position(…)` plus slicing in Rust.
- For `put`, split the rest at its first space: key before, value after (possibly empty). For `get` and `delete`, the rest must be a non-empty key containing no space.
- Avoid helpers that collapse whitespace (`strings.Fields`, `split_whitespace`): they lose the spaces of the value and accept `put  a b`.
- Keep the error responses in the session loop: the engine should only see valid commands.

## How to test locally

```sh
cat > /tmp/kv-scenario.sh <<'SCENARIO'
printf 'put empty \nget empty\nput a\nPUT a 1\n\nget a' | kv data
kv || echo "exit=$?"
SCENARIO
sh harness/run.sh < /tmp/kv-scenario.sh
```

## Debugging tips

- `value` without the trailing space for an empty value: your writer trims or your parser treats the empty value as missing.
- `put a` is accepted: you split on "any number of spaces"; require exactly one separator.
- The usage test fails although you print an error: the message must go to stderr, start with `error: usage` and stdout must stay empty.
- Strange characters in your output for binary keys: you converted bytes to a text type that replaces invalid UTF-8.

## Acceptance criteria

- The value is the rest of the line, spaces included.
- An empty value is stored and differs from `not_found`.
- An unknown command answers `error unknown command` and the session continues.
- Command names are case-sensitive and must start the line.
- `put` without a key or value answers `error bad arguments` and changes nothing.
- `get` and `delete` take exactly one non-empty key.
- Empty lines produce no response.
- A final line without a newline is still executed.
- UTF-8 bytes are stored verbatim.
- Control and high bytes survive a put/get round trip.
- `kv` without exactly one directory argument fails on stderr with exit 1.
