## Vector Distance Metrics (Euclidean & Cosine)

Semantic similarity relies on vector distances measuring geometric separation.

### Mental Model: Distance Equations

1. **Euclidean Distance ($L_2$)**:
   $$d(a, b) = \sqrt{sum_{i=1}^n (a_i - b_i)^2}$$
2. **Cosine Distance**:
   $$d_{\text{cos}}(a, b) = 1 - \frac{a \cdot b}{|a| |b|}$$
   - If either vector has zero magnitude ($|a| = 0$ or $|b| = 0$), return:
     `{"error": "cosine distance is undefined for a zero vector"}`.

### Your Goal in this Stage

Compute `"euclidean"` or `"cosine"` distance for `op: "distance"`.

#### Input Format

```json
{ "op": "distance", "metric": "euclidean", "a": [0, 0], "b": [3, 4] }
```

#### Output Format

```json
{ "distance": 5 }
```

### Step-by-Step Implementation Guide

1. **Euclidean**: Sum squared differences, take square root.
2. **Cosine**: Compute dot product divided by product of norms. Return $1 - \text{similarity}$.
3. **Zero vector check**: Reject zero-magnitude vectors for cosine distance.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Computes Euclidean and Cosine distances.
- ✅ Handles zero-vector edge case for cosine distance.
