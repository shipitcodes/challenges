## Exact distances in every language

You already have a command session and a store of integer vectors. Now you add the calculation that holds up the whole engine: the **distance** between two vectors. You expose it as a calculator command, `distance`, which does not use the store. The searches in later stages will reuse exactly this function.

### The two metrics

**Euclidean distance** measures the length of the segment between two points:

$$
d_{\text{euc}}(a, b) = \sqrt{\sum_{i=1}^{n} (a_i - b_i)^2}
$$

**Cosine distance** compares directions and ignores magnitude: two parallel vectors are at distance 0, two perpendicular ones at 1, and two opposite ones at 2.

$$
d_{\cos}(a, b) = 1 - \frac{\sum_{i} a_i b_i}{\sqrt{\left(\sum_{i} a_i^2\right)\left(\sum_{i} b_i^2\right)}}
$$

Cosine is common with text embeddings, where the vector's direction encodes meaning and its length adds little.

### Why the order of operations is part of the contract

The [IEEE 754](https://standards.ieee.org/ieee/754/6210/ "Floating-point arithmetic standard: these five operations are correctly rounded") operations `+`, `-`, `*`, `/`, and square root give the same result in Python, TypeScript, and Go when applied in the same order. That is why the contract fixes the calculation:

1. Compute the sums with **exact integers**: $S = \sum (a_i - b_i)^2$ for Euclidean; $p = \sum a_i b_i$, $n_a = \sum a_i^2$, and $n_b = \sum b_i^2$ for cosine. With components between -1000 and 1000 and up to 64 dimensions, $S \le 256\,000\,000$ and $n_a \cdot n_b \le 4.1 \times 10^{15}$: they fit exactly even in a JavaScript `number` (exact up to $2^{53}$).
2. Euclidean: a single [square root](ref:sqrt "64-bit floating-point square root") of the integer $S$.
3. Cosine: multiply the integers $n_a \cdot n_b$, take **one** square root of that product, divide $p$ by it, and subtract the quotient from 1.

Other algebraically equal formulas, such as $\sqrt{n_a} \cdot \sqrt{n_b}$, can differ in the last bit. The tests avoid borderline cases, but the formula above is the one that defines the result.

### Output format

`distance <value>` with **exactly six decimals**, rounding the floating-point value: `5.000000`, `0.292893`. Use your language's fixed-point formatting ([fixed format](ref:fixed-format "Formats a number with a fixed number of decimals")). No test value lands exactly on a decimal tie, so each language's tie rule does not matter.

### The `distance` command

| Field (in order) | Value                                |
| ---------------- | ------------------------------------ |
| `metric`         | `"euclidean"` or `"cosine"`          |
| `a`              | a vector following the stage 1 rules |
| `b`              | a vector following the stage 1 rules |

Errors, in this order:

1. `error invalid metric`, `error invalid a`, `error invalid b` when the field is missing or invalid.
2. `error dimension mismatch: expected <len(a)>, got <len(b)>` when the lengths differ.
3. `error zero vector` when the metric is cosine and either operand is the zero vector: the angle is undefined. Euclidean accepts zero vectors.

`distance` **does not consult the store**: it neither depends on its dimension nor modifies it.

```jsonl
{"op":"distance","metric":"euclidean","a":[0,0],"b":[3,4]}
{"op":"distance","metric":"euclidean","a":[1,2,3],"b":[4,6,9]}
{"op":"distance","metric":"cosine","a":[1,0],"b":[1,1]}
{"op":"distance","metric":"cosine","a":[1,2],"b":[-2,-4]}
{"op":"distance","metric":"cosine","a":[8,16,24],"b":[2,4,7]}
{"op":"distance","metric":"cosine","a":[0,0],"b":[1,0]}
{"op":"distance","metric":"euclidean","a":[1,2],"b":[1,2,3]}
{"op":"distance","metric":"manhattan","a":[1],"b":[2]}
```

```text
distance 5.000000
distance 7.810250
distance 0.292893
distance 2.000000
distance 0.002591
error zero vector
error dimension mismatch: expected 2, got 3
error invalid metric
```

### How to implement it

- Write a distance function that receives the metric and two already validated vectors. Exact and approximate search will call it thousands of times: it should neither validate nor print.
- Store vectors as integers. In Python, `int` is exact; in TypeScript, integers of this size are exact in `number`; in Go, use `int64` and convert to `float64` just before the square root.
- In Go, the compiler may fuse `x*y + z` into one instruction on some architectures. Integer sums remove that risk; if you work with `float64` from the start, the result is still exact because every intermediate value is a small integer.

### Debugging

- You print `5` or `5.0`: always format with six decimals.
- A cosine result differs in the sixth decimal: check that you take a single square root of the product and that the sums are integers.
- `error invalid a` when you expected `invalid metric`: validate `metric` first.
- The distance between two identical vectors prints `-0.000000`: it should not happen with the formula above; check the order of the subtraction.

### Acceptance criteria

- Computes an integer Euclidean distance.
- Rounds irrational roots to six decimals.
- Returns zero for identical vectors.
- Exact sum with 64 dimensions at the limits.
- Computes cosine distance for several angles.
- Cosine distance ignores magnitude; Euclidean does not.
- Keeps products exact with large magnitudes.
- Rejects cosine with a zero vector.
- Rejects operands of different lengths.
- Validates `metric`, `a`, and `b` in order.
- Computes distances independently of the store.
