## The exact baseline: scan the whole store

You already store vectors and measure distances. Now you add the central query of a search engine: given a query vector, return its **k nearest neighbours** (k-NN). In this stage you do it the simplest, most trustworthy way: compute the distance to **every** vector. This exact search is the yardstick you will measure the approximate index against at the end of the project.

### The model

1. The candidates are all live vectors in the store. Under cosine, stored zero vectors are **not** candidates (their distance is undefined).
2. Compute the distance from the query to each candidate with the stage 2 function.
3. Sort by the key **(distance, id)**: distance ascending first; if two distances are identical, the smaller id comes first.
4. Return the first k. With fewer than k candidates, return them all.

Ids compare **byte by byte** (ASCII order), not by language rules: `-x` < `.x` < `B` < `_x` < `a10` < `a9` < `b`. In Python and Go ordinary string comparison already does this; in TypeScript `<` and `>` do too, but [localeCompare](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/localeCompare "Compares by a language's rules, not by code") does not.

### The `search` command

| Field (in order) | Value                                                                      |
| ---------------- | -------------------------------------------------------------------------- |
| `vector`         | the query, following the stage 1 vector rules                              |
| `k`              | integer from 1 to 10000                                                    |
| `metric`         | `"euclidean"` or `"cosine"`                                                |
| `mode`           | optional; `"exact"` (default). The `"approximate"` mode arrives in stage 8 |

Answer: `results <n>` followed by `n` `<id>:<distance>` pairs separated by spaces, with the distance in six decimals. Without candidates: `results 0`.

Errors, in this order: first the fields (`error invalid vector`, `error invalid k`, `error invalid metric`, `error invalid mode`); then the state:

- `error dimension mismatch: expected <d>, got <n>` when the store already has a dimension and the query has another length. If the store never had a dimension, there is nothing to compare and the answer is `results 0`.
- `error zero vector` when the metric is cosine and the query is the zero vector.

```jsonl
{"op":"upsert","id":"a","vector":[0,0]}
{"op":"upsert","id":"b","vector":[5,5]}
{"op":"upsert","id":"c","vector":[2,1]}
{"op":"upsert","id":"d","vector":[-3,0]}
{"op":"search","vector":[1,1],"k":2,"metric":"euclidean"}
{"op":"search","vector":[1,1],"k":10,"metric":"euclidean"}
{"op":"search","vector":[1,1,1],"k":1,"metric":"euclidean"}
{"op":"search","vector":[1,1],"k":0,"metric":"euclidean"}
```

```text
inserted a
inserted b
inserted c
inserted d
results 2 c:1.000000 a:1.414214
results 4 c:1.000000 a:1.414214 d:4.123106 b:5.656854
error dimension mismatch: expected 2, got 3
error invalid k
```

With cosine the order changes, because only direction matters:

```jsonl
{"op":"upsert","id":"z","vector":[0,0]}
{"op":"upsert","id":"a","vector":[1,0]}
{"op":"upsert","id":"b","vector":[0,1]}
{"op":"search","vector":[1,1],"k":3,"metric":"cosine"}
{"op":"search","vector":[1,1],"k":3,"metric":"euclidean"}
```

```text
inserted z
inserted a
inserted b
results 2 a:0.292893 b:0.292893
results 3 a:1.000000 b:1.000000 z:1.414214
```

### How to implement it

- Walk the map, build a list of (distance, id) pairs, and sort it with a two-level comparator ([sorting](ref:sort "Sorts a list by a key or a comparator")). Take the first k.
- Sorting everything costs $O(n \log n)$; a heap of size k costs $O(n \log k)$. Both work here: what matters is the exact order of the result.
- Compare distances as floating-point numbers, exactly as stage 2 computes them. Two distances tie only when their values are identical; then the id decides.
- Searches read the current state: an `upsert` that replaces a vector or a `delete` changes later queries.

### Debugging

- `a10` comes after `a9` in your output and before it in the expected one: you are comparing by language or by number; compare bytes.
- You return extra cosine results: exclude stored zero vectors.
- You get `results 0` where a dimension error was expected: the store keeps its dimension even when empty (stage 1).
- Tied distances come out in insertion order: ties are broken by id, not by arrival.

### Acceptance criteria

- Finds the k nearest Euclidean neighbours.
- Orders distance ties by id.
- Compares ids by bytes, not by locale.
- Returns everything when k exceeds the vector count.
- Answers `results 0` without candidates.
- Ranks by angle with cosine and by position with Euclidean.
- Excludes stored zero vectors under cosine.
- Rejects a zero query under cosine.
- Rejects queries of another dimension.
- Validates `vector`, `k`, `metric`, and `mode` in order.
- Reflects replacements and deletions in later searches.
- Accepts `mode` `exact` as the explicit default.
