## SET and GET: a shared store

Your server already serves many clients at once. Now it starts storing data: [SET](https://redis.io/docs/latest/commands/set/ "Stores a string under a key") saves a value under a key and [GET](https://redis.io/docs/latest/commands/get/ "Returns the string stored under a key") reads it back. There is a single database: what one connection writes, every other connection sees.

### Mental model: a dictionary of bytes

The store is a dictionary from key to value. Both are **byte strings**: they can be empty, contain spaces, `\r\n`, a zero byte or invalid UTF-8, and keys are case sensitive (`Key`, `key` and `KEY` are three keys). Never convert to text, trim or normalize them. In the next stages a value can also be a list and carry a deadline, so it helps to store an entry (type + value) rather than the bare string.

If you serve clients with threads, every command must take the lock before touching the dictionary and release it after writing its result, so two commands never interleave.

### The contract

- `SET key value` stores the value and replies `+OK\r\n`. If the key existed, its value is replaced.
- `GET key` replies with the value as a bulk string, or `$-1\r\n` (null bulk string) when the key does not exist.
- `SET key value NX` writes only if the key does **not** exist; `SET key value XX` writes only if it **does** exist. When the condition fails, nothing is written and the reply is `$-1\r\n`. Options ignore letter case (`nx` works).
- `SET` with an unknown option, or with `NX` and `XX` together, replies `-ERR syntax error\r\n` and writes nothing.
- Arity: `GET` takes exactly one key; `SET` needs at least a key and a value. The errors are the ones from the previous stage: `-ERR wrong number of arguments for 'get' command`, and the same for `'set'`.

The _TTL_ stage will add the `EX` and `PX` options. Until then you may reply `syntax error` to them; no test of this stage uses them.

The test `set-nx`:

```text
A> SET lock a NX
A< +OK\r\n
A> SET lock b NX
A< $-1\r\n
A> GET lock
A< $1\r\na\r\n
A> SET other c nx
A< +OK\r\n
A> GET other
A< $1\r\nc\r\n
```

And `store-shared-between-connections`:

```text
A> SET shared 1
A< +OK\r\n
B> GET shared
B< $1\r\n1\r\n
B> SET shared 2
B< +OK\r\n
A> GET shared
A< $1\r\n2\r\n
```

### Implementation direction

- Use your language's hash map with byte keys (in Go a `string` can hold any bytes; in Rust use `Vec<u8>`; in Python, `bytes`).
- Parse the options of `SET` in a loop over the words after the value, so adding `EX` and `PX` later is one more branch. Validate all the options before writing anything.
- Add `set` (arity -3) and `get` (arity 2) to your command table.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET "my key" "two\r\nlines"
B: GET "my key"
A: SET k v NX
A: SET k v XX
A: SET k v BOGUS
EOF
```

By hand: `redis-cli -p 6380 SET greeting hola`, then `redis-cli -p 6380 GET greeting`.

### Debugging

- `binary-safe-keys-and-values` fails on the empty value or `\xff\x00end`: you converted to text or you treat an empty string as "missing". `GET` of an empty value is `$0\r\n\r\n`, not `$-1\r\n`.
- `set-nx` or `set-xx` reply `+OK` when they should not: the condition is checked after writing, or it ignores case in the option.
- `set-syntax-errors` stores something: validate the options before changing the dictionary.
- `store-shared-between-connections` shows `$-1` on `B`: each connection has its own dictionary instead of one shared store.

### Acceptance criteria

- `set-then-get`: `SET greeting hola` replies `+OK` and `GET greeting` returns `hola`.
- `get-missing-key`: `GET` of a missing key returns `$-1\r\n`.
- `set-overwrites`: a second `SET` replaces the value.
- `binary-safe-keys-and-values`: keys and values with spaces, `\r\n`, empty strings and arbitrary bytes round-trip intact.
- `keys-are-case-sensitive`: `Key`, `key` and `KEY` are different keys.
- `store-shared-between-connections`: two connections read and write the same data.
- `set-nx`: `NX` (in any case) only writes missing keys and otherwise returns `$-1`.
- `set-xx`: `XX` only writes existing keys and otherwise returns `$-1`.
- `set-syntax-errors`: `NX XX` together and unknown options return `-ERR syntax error` and write nothing.
- `get-and-set-arity`: `GET`, `GET a b` and `SET k` return their arity errors.
- `pipelined-writes-apply-in-order`: pipelined `SET`/`GET` commands run in the order sent.
