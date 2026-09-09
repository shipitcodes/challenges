## Memory Limits with cgroups v2

**Control Groups (cgroups)** enforce resource boundaries. In cgroups v2, limits are applied by writing into files under `/sys/fs/cgroup`.

### Mental Model: Memory cgroup v2 Files

1. Write max allowed memory in bytes into `<name>/memory.max`.
2. Enlist process PID into `<name>/cgroup.procs`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "memory-limit"`, group `name`, `pid`, and `bytes`. Output planned file `writes`.

#### Input Format

```json
{
  "op": "memory-limit",
  "name": "demo",
  "pid": 42,
  "bytes": 67108864
}
```

#### Output Format

```json
{
  "writes": [
    ["demo/memory.max", "67108864"],
    ["demo/cgroup.procs", "42"]
  ]
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Ensure positive `pid` and `bytes`.
2. **Construct writes**:
   - `["${name}/memory.max", String(bytes)]`
   - `["${name}/cgroup.procs", String(pid)]`
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Plans writes for `memory.max` and `cgroup.procs`.
- ✅ Converts integers to string payloads.
