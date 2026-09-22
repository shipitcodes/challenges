## Write Amplification Measurement

The **Write Amplification Factor (WAF)** measures physical disk writes relative to logical user writes:
$$\text{WAF} = \frac{\text{Total Bytes Written to Disk (WAL + SSTables + Compaction)}}{\text{Logical User Bytes Ingested}}$$

### Mental Model: I/O Accounting

Track logical user payload bytes against disk writes across WAL append, initial flush, and recurring compaction rewrites.

### Your Goal in this Stage

Track and report write amplification metrics for `op: "write-amplification"`.

#### Input Format

```json
{
  "op": "write-amplification",
  "fixture": "representative"
}
```

#### Output Format

```json
{
  "capability": "write-amplification",
  "status": "ok"
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `op === "write-amplification"` and `fixture`.
2. **Compute metrics**: Track physical bytes written vs user bytes.
3. **Emit output**: Print JSON response.

### Acceptance Criteria

- ✅ Tracks physical vs logical writes accurately.
- ✅ Evaluates write amplification factor.
