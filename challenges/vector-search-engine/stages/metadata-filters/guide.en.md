## Filter before you rank

Your exact search already returns the k nearest neighbours of the whole store. In practice you almost always search inside a subset: "documents in Spanish", "Go code", "products in stock". That is why you stored metadata in stage 1. Now `search` accepts a **filter** and considers only the vectors that satisfy it.

### The model

A filter is an object of string key–value pairs, for example `{"kind":"code","lang":"go"}`. A vector **satisfies** the filter when its metadata contains **every** filter key and each value is **identical**:

- It is a conjunction: every key must match.
- If the vector lacks a filter key, it does not satisfy the filter.
- Comparison is exact text: it is case-sensitive, does not trim spaces, and `""` is a valid value.
- Every vector satisfies the empty filter `{}`.
- Current metadata is used: an `upsert` replaces the whole metadata, and an `upsert` without `metadata` leaves the vector without metadata.

The filter applies **before** choosing the best k: candidates that fail it are discarded first, then the rest are sorted and cut. That is why a filtered exact search returns k results whenever k eligible candidates exist. The other candidate rules still apply (cosine excludes zero vectors).

### Contract

`search` takes one more optional field, validated after `mode`:

| Field    | Value                                            |
| -------- | ------------------------------------------------ |
| `filter` | optional; an object whose values are all strings |

A filter that is not an object, or that has any non-string value, answers `error invalid filter`. As a field error, it is reported before state errors (dimension or zero vector).

```jsonl
{"op":"upsert","id":"n1","vector":[0,0],"metadata":{"kind":"note","lang":"es"}}
{"op":"upsert","id":"c1","vector":[1,0],"metadata":{"kind":"code","lang":"go"}}
{"op":"upsert","id":"c2","vector":[3,0],"metadata":{"kind":"code","lang":"ts"}}
{"op":"upsert","id":"c3","vector":[0,4],"metadata":{"kind":"code","lang":"go"}}
{"op":"upsert","id":"p1","vector":[1,1]}
{"op":"search","vector":[0,0],"k":3,"metric":"euclidean","filter":{"kind":"code"}}
{"op":"search","vector":[0,0],"k":5,"metric":"euclidean","filter":{"kind":"code","lang":"go"}}
{"op":"search","vector":[1,1],"k":5,"metric":"euclidean","filter":{"owner":"ana"}}
{"op":"search","vector":[0,0],"k":1,"metric":"euclidean","filter":{"kind":3}}
```

```text
inserted n1
inserted c1
inserted c2
inserted c3
inserted p1
results 3 c1:1.000000 c2:3.000000 c3:4.000000
results 2 c1:1.000000 c3:4.000000
results 0
error invalid filter
```

### How to implement it

- Write an "is this id eligible?" function that takes the filter and the metric. Put every candidate rule there: the filter and the cosine zero-vector exclusion. In stage 9 you will reuse it on the approximate index.
- Iterate over the **filter's** keys, not the metadata's: what matters is that every requested key exists and matches.
- In Python, `meta.get(key) == value` works because values are always strings; in TypeScript, use `Object.hasOwn` so a missing key is not confused with an inherited one.

### Debugging

- A vector without metadata shows up under a filter: a missing key never matches.
- `Code` matches `code`: do not normalize values.
- After an `upsert` without `metadata`, the vector still satisfies the old filter: `upsert` replaces the whole metadata.
- You get `error dimension mismatch` instead of `error invalid filter`: validate every field before the state.

### Acceptance criteria

- Filters by one metadata key.
- Requires every filter key to match.
- Excludes vectors that lack the key.
- An empty filter excludes nothing.
- Compares values as exact strings.
- Uses current metadata after a replacement.
- Combines filter, cosine, and k above the eligible set.
- Rejects filters that are not objects of strings.
