## Randomness you can repeat

Your engine already answers exact queries. From here on you build the HNSW index, and HNSW needs randomness: every node receives a random **level** that decides how many graph layers it appears in. The tests, however, need two implementations in different languages to produce the same graph. The answer is a seeded pseudo-random generator defined with exact integer operations.

In this stage you implement that generator, the integer rule that turns a random number into a level, and a command that generates test vectors without sending thousands of lines through stdin.

### splitmix64

[splitmix64](https://prng.di.unimi.it/splitmix64.c "64-bit generator by Steele, Lea, and Flood, published by Sebastiano Vigna") keeps a 64-bit unsigned state. Every call to `next()` does, with arithmetic **modulo $2^{64}$**:

```text
state = seed
next():
    state = state + 0x9E3779B97F4A7C15
    z = state
    z = (z XOR (z >> 30)) * 0xBF58476D1CE4E5B9
    z = (z XOR (z >> 27)) * 0x94D049BB133111EB
    return z XOR (z >> 31)
```

`>>` is a logical right shift, and every sum or product is reduced to 64 bits. With seed 0, the first value is `16294208416658607535` (`0xe220a8397b1dcdaf` in hexadecimal), the value published by the authors: use it to check your implementation.

How to get 64-bit wraparound in each language:

- **Go**: the `uint64` type already wraps modulo $2^{64}$; you need nothing else.
- **Python**: integers are unbounded, so apply a mask after every sum and product: `x = (x * C) & 0xFFFFFFFFFFFFFFFF`.
- **TypeScript**: a `number` is only exact up to $2^{53}$, so use [BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt "Arbitrary-precision integers; literals end in n"): literals such as `0x9E3779B97F4A7C15n` and `BigInt.asUintN(64, x * C)` or `(x * C) & MASK`. Do not mix `BigInt` and `number` in one operation; convert at the end with `Number(...)` once the value is small. Another technique represents the state as two 32-bit halves, but the 64-bit product becomes much longer; BigInt is enough for this project's sizes.

### Integer levels

The HNSW paper assigns the level with $\lfloor -\ln(U) \cdot m_L \rfloor$, a logarithm of a random real number. Here we use an equivalent rule with integers only: the level is the number of **trailing zeros of the number written in base M**, capped by `maxLevel`:

```text
level(r, M, maxLevel):
    level = 0
    while level < maxLevel and r mod M == 0:
        r = r div M
        level = level + 1
    return level
```

A random value is a multiple of M with probability $1/M$, so $P(\text{level} \ge L) \approx M^{-L}$: the same geometric distribution as the logarithm formula with $m_L = 1/\ln M$. With M = 4, one node in four rises at least to layer 1 and one in sixteen to layer 2.

### Commands in this stage

| Command    | Fields (in validation order)                                                                                           | Answer                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `random`   | `seed` (0 to 4294967295), `count` (1 to 1000)                                                                          | `random <v1> <v2> …` in unsigned decimal |
| `levels`   | `seed`, `m` (2 to 64), `count` (1 to 1000), optional `maxLevel` (0 to 16, default 16)                                  | `levels <l1> <l2> …`                     |
| `generate` | `prefix`, `count` (1 to 10000), `dim` (1 to 64), `low`, `high` (-1000 to 1000), `seed`, optional `buckets` (1 to 1000) | `generated <count>`                      |

- Every command creates a **fresh** generator from its `seed`: two commands with the same seed produce the same thing.
- `levels` takes one `next()` value per level, in order.
- `generate` takes the values in order: first the `dim` components of vector 0, then those of vector 1, and so on. Each component is `low + (next() mod (high - low + 1))`.
- The id of vector `i` is `prefix` followed by `i` with four digits: `g0000`, `g0001`, … The `prefix` follows the id rules and has 1 to 16 characters.
- With `buckets`, vector `i` gets the metadata `{"bucket":"<i mod buckets>"}`; without `buckets`, it has no metadata.
- Each vector is stored as a stage 1 `upsert`: existing ids are replaced. Before generating anything, if the store already has a dimension and `dim` differs, the answer is `error dimension mismatch: expected <d>, got <dim>` and the store does not change.
- Field errors: `error invalid <field>`. When `low` is greater than `high`, the answer is `error invalid high`.

```jsonl
{"op":"random","seed":0,"count":3}
{"op":"levels","seed":1,"m":4,"count":16}
{"op":"levels","seed":3,"m":2,"count":12,"maxLevel":1}
{"op":"random","seed":9,"count":4}
{"op":"generate","prefix":"g","count":3,"dim":4,"low":-5,"high":5,"seed":9}
{"op":"get","id":"g0000"}
{"op":"get","id":"g0002"}
{"op":"generate","prefix":"g","count":1,"dim":2,"low":0,"high":9,"seed":1}
```

```text
random 16294208416658607535 7960286522194355700 487617019471545679
levels 0 0 0 0 0 3 0 0 1 0 0 0 3 0 1 0
levels 0 0 0 0 1 0 1 1 1 1 1 0
random 12587370737594032228 13847876567842155106 4894335158745139638 14477257330446655584
generated 3
vector g0000 -3 -1 -2 -1
vector g0002 2 -1 -2 -5
error dimension mismatch: expected 4, got 2
```

Check the first component by hand: `12587370737594032228 mod 11 = 2` and `-5 + 2 = -3`.

### Debugging

- Your values match on the first number and then diverge: mask the state addition too, not only the products.
- In TypeScript you get numbers with decimals or huge values in scientific notation: you mixed `number` and `BigInt`.
- Every level comes out 0 with M = 2: check that the loop divides `r` on each pass and compares against `maxLevel`.
- Generated vectors do not match `get`: the order is vector by vector, component by component, and every `generate` starts a fresh generator.

### Acceptance criteria

- Reproduces the published splitmix64 sequence for seed 0.
- Applies 64-bit wraparound.
- Restarts the generator on every command.
- Computes levels in base 4.
- Computes levels in base 2.
- Caps levels with `maxLevel`.
- A large base makes high levels rare.
- Generates vectors from the sequence.
- Assigns `bucket` metadata to generated vectors.
- Replaces existing ids and respects the dimension.
- With `low` equal to `high` every component is the same.
- Validates `random`, `levels`, and `generate` fields.
