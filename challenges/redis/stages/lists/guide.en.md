## Lists

So far every value is a string. Redis also stores **lists**: ordered sequences of byte strings that you can grow and shrink from either end. They are how many applications build job queues: producers `RPUSH`, workers `LPOP`. In this stage your entries gain a second type.

### Mental model: a deque per key

A list key holds a sequence that you can efficiently extend or shorten at both ends. Each entry in your dictionary now needs a type tag (string or list) next to its value. Two rules give lists their shape in Redis:

- A list is created by the first push; there is no "create empty list" command.
- A list that loses its last element **stops existing**: the key disappears, `EXISTS` returns 0 and `DBSIZE` does not count it.

### The contract

- [RPUSH](https://redis.io/docs/latest/commands/rpush/ "Appends values at the end of a list") `key value [value ...]` appends the values at the end, in order, and replies with the list's new length.
- [LPUSH](https://redis.io/docs/latest/commands/lpush/ "Inserts values at the head of a list") `key value [value ...]` inserts each value at the head, one after another, so `LPUSH l a b c` leaves `c b a`.
- [LPOP](https://redis.io/docs/latest/commands/lpop/ "Removes and returns the first element") `key` and [RPOP](https://redis.io/docs/latest/commands/rpop/ "Removes and returns the last element") `key` remove and return the first or last element as a bulk string; on a missing key they return `$-1\r\n`.
- [LLEN](https://redis.io/docs/latest/commands/llen/ "Returns the length of a list") `key` returns the length; a missing key has length `:0`.
- [LRANGE](https://redis.io/docs/latest/commands/lrange/ "Returns a range of elements") `key start stop` returns the elements from `start` to `stop`, **both included**, as an array of bulk strings. A missing key returns `*0\r\n`.
- Arity: `rpush` and `lpush` need a key and at least one value (-3), `lpop`, `rpop` and `llen` take one key, and `lrange` takes exactly a key and two indexes (4).

Redis 6.2 added an optional count to `LPOP` and `RPOP` (`LPOP key 2`); it is not part of this project and is not assessed.

### LRANGE indexes

Indexes start at 0; negative indexes count from the end (`-1` is the last element, `-2` the one before). For a list of length `n`, Redis computes the range like this:

1. If `start < 0`, add `n`. If `stop < 0`, add `n`.
2. If `start` is still negative, use 0.
3. If `start > stop` or `start >= n`, the result is an empty array, `*0\r\n`.
4. If `stop >= n`, use `n - 1`.

The test `lrange-negative-and-clamped-indexes` on the list `a b c d e`:

```text
A> LRANGE l -2 -1
A< *2\r\n$1\r\nd\r\n$1\r\ne\r\n
A> LRANGE l 0 -2
A< *4\r\n$1\r\na\r\n$1\r\nb\r\n$1\r\nc\r\n$1\r\nd\r\n
A> LRANGE l -100 1
A< *2\r\n$1\r\na\r\n$1\r\nb\r\n
A> LRANGE l -3 100
A< *3\r\n$1\r\nc\r\n$1\r\nd\r\n$1\r\ne\r\n
```

`start` and `stop` must be integers written in decimal: `0`, or an optional `-` followed by digits. Anything else (`a`, `1.5`) gets `-ERR value is not an integer or out of range\r\n`. Redis is strict here: it also rejects `+1`, spaces and leading zeros such as `01`; the tests only use clearly non-numeric values. You will reuse this integer parser for expiry times.

An array reply is `*` + the number of elements + `\r\n`, followed by each element already encoded. With `empty-list-is-deleted` you can see the list vanish:

```text
A> RPUSH l x
A< :1\r\n
A> LLEN l
A< :1\r\n
A> LPOP l
A< $1\r\nx\r\n
A> LLEN l
A< :0\r\n
A> EXISTS l
A< :0\r\n
A> DBSIZE
A< :0\r\n
A> RPOP l
A< $-1\r\n
```

### Implementation direction

- Use a structure that is cheap at both ends: a deque (`collections.deque` in Python, `VecDeque` in Rust) or a slice you trim from both sides in Go.
- After every pop, check whether the list became empty and, if so, delete the key.
- The next stage defines what happens when a list command finds a string (and vice versa). Keep the type tag ready; for now no test mixes types.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: RPUSH jobs j1 j2 j3
B: LPOP jobs
A: LRANGE jobs 0 -1
A: LRANGE jobs -1 -2
A: LRANGE jobs x 1
EOF
```

### Debugging

- `lpush-prepends-each-value` returns `a b c`: you inserted the whole group at the head instead of one value at a time.
- `lrange-negative-and-clamped-indexes` fails on `-100 1`: you return empty when `start` is negative after adding `n`, instead of using 0.
- `lrange-empty-ranges` replies with an error or `$-1`: an empty range is `*0\r\n`.
- `empty-list-is-deleted` shows `:1` for `EXISTS` or `DBSIZE`: you left an empty list in the dictionary.
- `lrange-rejects-non-integer` accepts `1.5`: your integer parser is too lenient (for example, it truncates decimals).

### Acceptance criteria

- `rpush-appends-and-returns-length`: `RPUSH` appends at the end and returns 1 and then 3.
- `lpush-prepends-each-value`: `LPUSH l a b c` followed by `LPUSH l z` leaves `z c b a`.
- `lpop-and-rpop`: `LPOP` and `RPOP` remove from each end.
- `missing-list-reads`: on a missing key, `LPOP`/`RPOP` return `$-1`, `LLEN` returns `:0` and `LRANGE` returns `*0`.
- `lrange-positive-indexes`: positive ranges include both ends.
- `lrange-negative-and-clamped-indexes`: negative indexes count from the end and out-of-range values are clamped.
- `lrange-empty-ranges`: inverted or out-of-range ranges return `*0`.
- `empty-list-is-deleted`: a list that becomes empty no longer exists.
- `list-values-binary-safe`: empty strings, spaces, `\r\n` and UTF-8 bytes are kept as elements.
- `lrange-rejects-non-integer`: non-integer indexes return `value is not an integer or out of range`.
- `list-arity-errors`: each list command reports its arity error with its lowercase name.
- `list-as-queue-between-clients`: two connections share a list and pop in arrival order.
- `lists-with-del-and-dbsize`: lists count in `DBSIZE` and `DEL` removes them.
