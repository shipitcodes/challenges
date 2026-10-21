## Compression Logic: Choice Function ($\text{Ch}$)

During each of SHA-256's 64 compression rounds, non-linear bitwise functions mix state variables. The **Choice** function selects bits from $y$ or $z$ conditioned on $x$.

### Mental Model: Choice Definition

$$
\text{Ch}(x, y, z) = (x \land y) \oplus (\neg x \land z)
$$

- If bit $k$ of $x$ is 1, bit $k$ of $y$ is selected.
- If bit $k$ of $x$ is 0, bit $k$ of $z$ is selected.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "choice"` and 32-bit unsigned integers `x`, `y`, `z`. Return evaluated Choice in `value`.

#### Input Format

```json
{
  "op": "choice",
  "x": 4294967295,
  "y": 2863311530,
  "z": 1431655765
}
```

#### Output Format

```json
{
  "value": 2863311530
}
```

### Step-by-Step Implementation Guide

1. **Evaluate**: `((x & y) ^ (~x & z)) >>> 0`.
2. **Emit output**: Print JSON with `value`.

### Acceptance Criteria

- ✅ Precise 32-bit Choice evaluation.
- ✅ Preserves unsigned integer format.

## Output and errors

Multiline examples are formatted for readability. Emit compact JSON without optional spaces, with properties in the order shown by the output examples, and a final newline. Keep logs off stdout. Tests compare exact text.
Invalid inputs use stderr containing `error`, empty stdout, and exit 1. Valid inputs exit 0. Serialize integer results as JSON integers.
