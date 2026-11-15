## DEL, EXISTS and DBSIZE

Your server stores strings that every client shares. Now add the commands that delete and count keys. They look trivial, but each one counts in its own way, and clients rely on those exact numbers. `DBSIZE` will also be your window into the database in later stages: it is how the tests see keys that nobody reads anymore.

### The contract

- [DEL](https://redis.io/docs/latest/commands/del/ "Deletes keys and returns how many existed") `key [key ...]` deletes each key that exists and replies with the **number of keys actually deleted** as an integer. A key that does not exist adds nothing; a key repeated in the same command is deleted once, so it counts once.
- [EXISTS](https://redis.io/docs/latest/commands/exists/ "Counts how many of the given keys exist") `key [key ...]` counts **every argument** that names an existing key, repetitions included: `EXISTS a a a` replies `:3` if `a` exists.
- [DBSIZE](https://redis.io/docs/latest/commands/dbsize/ "Returns the number of keys in the database") replies with the number of keys in the database. It takes no arguments.
- Arity: `DEL` and `EXISTS` need at least one key (arity -2); `DBSIZE` takes none (arity 1). The errors use `'del'`, `'exists'` and `'dbsize'`.
- A deleted key behaves exactly like a key that never existed: `GET` returns `$-1`, and a new `SET` creates it again from scratch. Deletions are visible to every connection.

The test `del-counts-existing-keys`:

```text
A> SET a 1
A< +OK\r\n
A> SET b 2
A< +OK\r\n
A> DEL a b c
A< :2\r\n
A> DEL a b c
A< :0\r\n
```

And `exists-counts-arguments` shows the difference with `DEL`:

```text
A> EXISTS a
A< :1\r\n
A> EXISTS a b missing
A< :2\r\n
A> EXISTS a a a
A< :3\r\n
```

### Implementation direction

- For `DEL`, go through the keys in order and remove each one that is still present; a repeated key is already gone the second time, which gives you the "counts once" rule for free.
- For `EXISTS`, do not remove duplicates from the arguments: check each one.
- Integer replies are `:` + the number in decimal + `\r\n`. Write a helper; many later commands need it.
- `DBSIZE` is the size of your dictionary. Keep it that simple: in the _Active expiry_ stage you will see why Redis counts what is actually stored.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET a 1
A: SET b 2
B: EXISTS a a b c
B: DEL a a c
A: DBSIZE
EOF
```

### Debugging

- `del-duplicate-key-counts-once` replies `:2`: you count arguments instead of keys that were actually removed.
- `exists-counts-arguments` replies `:1` to `EXISTS a a a`: you removed duplicates before counting.
- `dbsize-tracks-keys` grows when overwriting `a`: `SET` on an existing key must replace the entry, not add a second one.
- `del-exists-dbsize-arity` returns `:0` to `DEL` without keys: check the arity before running the command.

### Acceptance criteria

- `del-existing-key`: `DEL` of an existing key returns `:1` and the key disappears.
- `del-counts-existing-keys`: `DEL a b c` with two existing keys returns `:2`, and repeating it returns `:0`.
- `del-duplicate-key-counts-once`: `DEL a a` returns `:1`.
- `exists-counts-arguments`: `EXISTS` counts each argument that exists, including repetitions.
- `exists-after-delete-and-recreate`: `EXISTS` follows deletion and re-creation of a key.
- `dbsize-tracks-keys`: `DBSIZE` counts the stored keys after inserts, overwrites and deletions.
- `delete-visible-to-other-clients`: a key deleted by `B` is missing for `A`.
- `del-exists-dbsize-arity`: `DEL` and `EXISTS` without keys and `DBSIZE extra` return their arity errors.
- `lowercase-commands`: `del`, `exists` and `dbsize` in lowercase work.
