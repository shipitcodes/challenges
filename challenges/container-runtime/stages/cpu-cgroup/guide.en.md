## CPU Limits with cgroups v2 (Quota and Period)

CPU bandwidth in cgroups v2 is controlled via `cpu.max`, taking two values: max allowed CPU runtime and period in microseconds (`"<quotaUs> <periodUs>"`).

### Mental Model: Proportional CPU Quota Calculation

Given `quota = 0.5` and `periodUs = 100000`:

- Allowed CPU quota: `Math.round(quota * periodUs) = 50000` us.
- Value written to `cpu.max`: `"50000 100000"`.
- Register process in `cgroup.procs`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "cpu-limit"`, `name`, `pid`, `quota`, and `periodUs`. Output planned `writes`.

#### Input Format

```json
{
  "op": "cpu-limit",
  "name": "demo",
  "pid": 42,
  "quota": 0.5,
  "periodUs": 100000
}
```

#### Output Format

```json
{
  "writes": [
    ["demo/cpu.max", "50000 100000"],
    ["demo/cgroup.procs", "42"]
  ]
}
```

### Step-by-Step Implementation Guide

1. **Compute microsecond quota**: `quotaUs = Math.round(quota * periodUs)`.
2. **Build writes**:
   - `["${name}/cpu.max", "${quotaUs} ${periodUs}"]`
   - `["${name}/cgroup.procs", String(pid)]`
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Correctly calculates microsecond quota.
- ✅ Sets `cpu.max` and `cgroup.procs`.
