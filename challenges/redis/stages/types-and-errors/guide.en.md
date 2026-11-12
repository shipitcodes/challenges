## Types and WRONGTYPE

Your keys can now hold strings or lists. What happens when a client runs `GET` on a list, or `RPUSH` on a string? Redis refuses with one specific error and leaves the data untouched. In this stage you add [TYPE](https://redis.io/docs/latest/commands/type/ "Returns the type of the value stored at a key") and make every command check the type of the key it touches.

### Mental model: commands belong to a type

Each command either works on one type or does not care:

- String commands: `GET`.
- List commands: `LPUSH`, `RPUSH`, `LPOP`, `RPOP`, `LLEN`, `LRANGE`.
- Commands for any key: `SET` (it replaces whatever was there, list included), `DEL`, `EXISTS`, `DBSIZE`, `TYPE`. `SET … NX` and `SET … XX` look only at whether the key exists, whatever its type.

A missing key is not "the wrong type": every command already defines what it does with a missing key (`GET` returns null, `LLEN` returns 0, `RPUSH` creates the list).

### The contract

- `TYPE key` replies `+string\r\n`, `+list\r\n`, or `+none\r\n` when the key does not exist. It takes exactly one key; otherwise it returns the arity error for `'type'`.
- A command used on a key of the other type replies, without changing anything:

```text
-WRONGTYPE Operation against a key holding the wrong kind of value\r\n
```

Notice that this error starts with `WRONGTYPE`, not with `ERR`: the first word of an error is its code, and clients use it to tell errors apart.

- Checks happen in this order: arity, then the command's own arguments (for example, the integers of `LRANGE`), then the key's type. So `LRANGE` on a string with indexes `a b` returns `value is not an integer or out of range`, and with valid indexes returns `WRONGTYPE`.
- In a pipeline, a `WRONGTYPE` is one more reply in its position; the following commands run normally.

The test `failed-command-changes-nothing`:

```text
A> RPUSH l a b
A< :2\r\n
A> GET l
A< -WRONGTYPE Operation against a key holding the wrong kind of value\r\n
A> LRANGE l 0 -1
A< *2\r\n$1\r\na\r\n$1\r\nb\r\n
A> SET s v
A< +OK\r\n
A> RPUSH s x
A< -WRONGTYPE Operation against a key holding the wrong kind of value\r\n
A> GET s
A< $1\r\nv\r\n
A> DBSIZE
A< :2\r\n
```

And `set-nx-and-xx-see-lists`: a list counts as an existing key for `NX` and `XX`, and `SET … XX` turns it into a string:

```text
A> RPUSH l a
A< :1\r\n
A> SET l v NX
A< $-1\r\n
A> TYPE l
A< +list\r\n
A> SET l v XX
A< +OK\r\n
A> TYPE l
A< +string\r\n
```

### Implementation direction

- Write one lookup helper that returns the entry (or "missing") and, separately, one check "this entry must be a list" that returns the `WRONGTYPE` reply. Calling them in every handler keeps the error in one place.
- Validate before you mutate: in `RPUSH`, check the type before creating or appending anything.
- An emptied list was deleted in the previous stage, so `TYPE` now reports `none` for it, and a later `SET` creates a string with no trace of the list.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET s v
A: RPUSH l a
A: TYPE s
A: TYPE l
A: LLEN s
A: GET l
A: LRANGE s a b
EOF
```

### Debugging

- The message differs by a word: copy it exactly, including `Operation against a key holding the wrong kind of value`, and the `-WRONGTYPE` prefix without `ERR`.
- `failed-command-changes-nothing` shows `DBSIZE` 3 or `GET s` changed: a failed `RPUSH` created a list or modified the string before checking the type.
- `set-replaces-a-list` replies `WRONGTYPE` to `SET`: `SET` works on keys of any type.
- `lrange-checks-indexes-before-type` returns `WRONGTYPE` first: parse the indexes before looking up the key.
- `type-reports-each-kind` returns `$6\r\nstring\r\n`: `TYPE` uses a simple string (`+string`), not a bulk string.

### Acceptance criteria

- `type-reports-each-kind`: `TYPE` reports `string`, `list` and `none`.
- `get-on-list-is-wrongtype`: `GET` on a list fails with `WRONGTYPE`.
- `list-commands-on-string-are-wrongtype`: `LPUSH`, `RPUSH`, `LPOP`, `RPOP`, `LLEN` and `LRANGE` on a string fail with `WRONGTYPE`.
- `failed-command-changes-nothing`: after a `WRONGTYPE`, the list and the string keep their values and `DBSIZE` does not change.
- `set-replaces-a-list`: `SET` on a list replaces it with a string.
- `set-nx-and-xx-see-lists`: `NX` and `XX` treat a list as an existing key.
- `emptied-list-has-no-type`: an emptied list reports `none` and can become a string.
- `lrange-checks-indexes-before-type`: `LRANGE` on a string reports invalid indexes before `WRONGTYPE`.
- `type-arity`: `TYPE` with zero or two keys returns the arity error.
- `wrongtype-in-pipeline`: a `WRONGTYPE` inside a pipeline keeps the order of the replies.
- `del-and-exists-across-types`: `EXISTS` and `DEL` count strings and lists together.
