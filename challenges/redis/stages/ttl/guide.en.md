## TTL and lazy expiry

Your server keeps strings and lists with Redis's types and errors. Caches, sessions and locks need keys that disappear on their own. In this stage keys get a **deadline**: you add [EXPIRE](https://redis.io/docs/latest/commands/expire/ "Sets a timeout on a key, in seconds"), [PEXPIRE](https://redis.io/docs/latest/commands/pexpire/ "Sets a timeout on a key, in milliseconds"), [TTL](https://redis.io/docs/latest/commands/ttl/ "Returns the remaining time to live in seconds"), [PTTL](https://redis.io/docs/latest/commands/pttl/ "Returns the remaining time to live in milliseconds"), [PERSIST](https://redis.io/docs/latest/commands/persist/ "Removes the timeout of a key") and the `EX`/`PX` options of `SET`.

### Mental model: an absolute deadline and a check on every read

Store, next to each entry, the **moment** it expires as an absolute time: milliseconds since the Unix epoch ([the system clock](ref:unix-time "Current time as milliseconds since 1970-01-01 UTC")), or "none". Do not store "seconds left" and do not count down with timers: a single absolute number answers every question, and it will still be valid after a restart in the snapshot stages.

A key whose deadline has passed is **logically gone**. This stage implements _lazy expiry_: before a command uses a key, check its deadline; if it has passed, delete the key right there and continue as if it never existed. `GET` returns null, `EXISTS` 0, `TTL` -2, `LLEN` 0, `TYPE` none, and `SET … NX` may create it again. The next stage adds the other half, deleting keys that nobody reads.

### The contract

- `EXPIRE key seconds` and `PEXPIRE key milliseconds` set (or replace) the deadline to _now + amount_. They reply `:1` if the key exists and `:0` if it does not. If the amount is 0 or negative, the deadline is already in the past: the key is deleted at once and the reply is still `:1`.
- `TTL key` replies the remaining seconds, `PTTL key` the remaining milliseconds. Both reply `:-2` if the key does not exist and `:-1` if it has no deadline. `TTL` rounds to the **nearest** second, exactly like Redis:

$$
\text{TTL} = \left\lfloor \frac{\text{remaining ms} + 500}{1000} \right\rfloor
$$

- `PERSIST key` removes the deadline and replies `:1`; it replies `:0` if the key does not exist or had no deadline.
- `SET key value EX seconds` and `SET key value PX milliseconds` store the value with a deadline. A plain `SET` (without `EX`/`PX`) **removes** any previous deadline. Options ignore case and combine with `NX`/`XX`.
- Errors, in this order of checks:
  - `EX` together with `PX`, or `EX`/`PX` without a following value: `-ERR syntax error`.
  - An amount that is not an integer (in `EXPIRE`, `PEXPIRE`, `EX` or `PX`): `-ERR value is not an integer or out of range`.
  - `EX` or `PX` with 0 or a negative value: `-ERR invalid expire time in 'set' command`.
  - No error writes anything.
- Arity: `ttl`, `pttl` and `persist` take one key; `expire` and `pexpire` take a key and an amount. Redis 7 also accepts the options `NX`, `XX`, `GT` and `LT` on `EXPIRE`; they are not part of this project.

The test `ttl-rounds-to-nearest-second` pipelines `SET` and `TTL` so no time passes between them: 2800 ms round to 3 and 2300 ms to 2.

```text
A> SET a v PX 2800
A> TTL a
A< +OK\r\n
A< :3\r\n
A> SET b v PX 2300
A> TTL b
A< +OK\r\n
A< :2\r\n
```

`key-disappears-after-deadline` waits until the deadline has passed:

```text
A> SET k v
A< +OK\r\n
A> PEXPIRE k 800
A< :1\r\n
A> GET k
A< $1\r\nv\r\n
-- sleep 1600
A> GET k
A< $-1\r\n
A> TTL k
A< :-2\r\n
A> EXISTS k
A< :0\r\n
```

Exact millisecond values depend on the clock, so the tests check `PTTL` with `range`: right after `EXPIRE k 100`, `PTTL` must be between 99000 and 100000 and prints `(integer in 99000..100000)`. Every time-dependent test leaves at least half a second of margin.

### Implementation direction

- Extend your lookup helper: if the entry has a deadline and `now >= deadline`, delete it and return "missing". Every command that touches a key goes through that helper, so lazy expiry costs one comparison.
- `DBSIZE` keeps counting what is stored, including keys that expired but were not touched yet. The next stage makes those disappear.
- Use integer arithmetic in milliseconds everywhere; convert `EX` and `EXPIRE` seconds by multiplying by 1000.
- When parsing `SET`, first walk all the options to detect syntax errors, then validate the amount.

### Testing locally

```sh
sh harness/run.sh <<'EOF'
A: SET k v EX 100
A: TTL k
range A 99000 100000 PTTL k
A: SET short v PX 300
sleep 600
A: GET short
A: SET k v EX 0
EOF
```

### Debugging

- `ttl-rounds-to-nearest-second` returns `:2` for 2800 ms: you are truncating instead of rounding. For 2300 ms, `:3` means you round up.
- `expire-sets-seconds` prints `:99`: same rounding issue, or you stored the deadline in seconds and lost precision.
- `set-clears-ttl` returns a positive `TTL`: a plain `SET` must remove the old deadline.
- `non-positive-expire-deletes` returns `:0` for `EXPIRE a 0`: the reply is `:1` because the key existed; then the key is gone.
- `expired-key-counts-as-missing` returns `$-1` for `SET … NX`: `NX` must see the expired key as missing, so check the deadline before checking existence.
- `invalid-expiry-arguments` ends with a `TTL` other than `-1`: an invalid `SET` or `EXPIRE` changed the key.

### Acceptance criteria

- `ttl-without-expiry`: `TTL` and `PTTL` return `-2` for missing keys and `-1` for keys without deadline.
- `expire-sets-seconds`: `EXPIRE k 100` returns `:1`, `TTL` returns 100 and `PTTL` is between 99000 and 100000.
- `pexpire-sets-milliseconds`: `PEXPIRE k 50000` gives a `TTL` of 50 and a `PTTL` between 49000 and 50000.
- `expire-missing-key`: `EXPIRE` and `PEXPIRE` on a missing key return `:0` and do not create it.
- `key-disappears-after-deadline`: after the deadline, `GET` returns null, `TTL` -2 and `EXISTS` 0.
- `set-with-ex-and-px`: `SET … EX`, `SET … PX` and lowercase `px` create keys with a deadline.
- `ttl-rounds-to-nearest-second`: 2800 ms report 3 and 2300 ms report 2.
- `set-clears-ttl`: a plain `SET` removes the previous deadline.
- `persist-removes-ttl`: `PERSIST` returns 1 when it removes a deadline and 0 otherwise.
- `expire-replaces-deadline`: each new `EXPIRE` replaces the previous deadline.
- `non-positive-expire-deletes`: `EXPIRE a 0` and `PEXPIRE b -5` return 1 and delete the key.
- `invalid-expiry-arguments`: invalid amounts and option combinations return Redis's errors and change nothing.
- `expiry-arity-errors`: `TTL`, `PTTL`, `EXPIRE`, `PEXPIRE` and `PERSIST` report their arity errors.
- `lists-can-expire`: a list with a deadline disappears like a string.
- `expired-key-counts-as-missing`: `SET … NX` on an expired key writes it again, without deadline.
