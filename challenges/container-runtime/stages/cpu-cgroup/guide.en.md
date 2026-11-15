You already create one cgroup per container with memory and process limits. CPU is limited in the same cgroup, but it behaves differently: at the limit nobody dies and nothing fails, the process simply **waits**. In this stage you add `--cpu` and observe it.

## Mental model

The `cpu` controller of [cgroups v2](https://docs.kernel.org/admin-guide/cgroup-v2.html#cpu-interface-files "The cpu.max and cpu.stat files of the cpu controller") splits time into **periods** (100,000 µs = 100 ms by default). `cpu.max` holds two numbers, `QUOTA PERIOD`: in each period, the group may use at most `QUOTA` microseconds of CPU, summing all its threads and all cores. When it runs out of quota, the kernel stops scheduling it until the next period: that's **throttling**.

- `--cpu 0.5` means "half a CPU": 50,000 µs every 100,000 µs.
- `--cpu 2` means "two CPUs": 200,000 µs per period, which can only be spent with two or more threads in parallel.
- `max 100000` means no quota.

`cpu.stat` counts what happened: `nr_periods` (periods with activity), `nr_throttled` (periods in which the quota ran out) and `throttled_usec` (total time spent waiting).

```chart
type: bar
title: CPU available in each 100 ms period
unit: ms
without --cpu (one core): 100
--cpu 0.5: 50
--cpu 0.25: 25
--cpu 0.1: 10
```

## Contract

Everything before still holds. New:

- `--cpu CPUS` writes `QUOTA 100000` to the container cgroup's `cpu.max`, before the command starts.
- `CPUS` has 1 to 4 integer digits and, optionally, a dot followed by 1 to 3 decimal digits: `2`, `0.5`, `1.25`, `0010`. No sign or exponent, and `.5` or `1.` are invalid.
- `QUOTA` = `CPUS` × 100,000, computed **exactly**: with 3 decimals it's always an integer.
- `QUOTA` must be at least 1,000 (that is, `CPUS` ≥ 0.01, the kernel's minimum). Otherwise, or if `CPUS` doesn't match the format, exit with 125 and `error:`.
- Without `--cpu`, `cpu.max` stays at `max 100000`.

## Examples

```sh
for c in 2 1.25 0.01 0.125 3.5 0010 0.29; do
  mycontainer run --cpu "$c" -- cat /sys/fs/cgroup/cpu.max
done
```

```text
200000 100000
125000 100000
1000 100000
12500 100000
350000 100000
1000000 100000
29000 100000
```

A busy loop consumes CPU nonstop; with `--cpu 0.1` it runs out of quota every period and `nr_throttled` grows:

```sh
mycontainer run --cpu 0.1 -- sh -c 'i=0; while [ $i -lt 50000 ]; do i=$((i + 1)); done; n=$(grep "^nr_throttled " /sys/fs/cgroup/cpu.stat | cut -d" " -f2); if [ "$n" -gt 0 ]; then echo throttled; else echo "not throttled"; fi'
```

It prints `throttled`. The same scenario without `--cpu` prints `not throttled`: without a quota there's nothing to run out of.

From outside, the container's cgroup shows the limit while it runs:

```sh
mkfifo ready
mycontainer run --cpu 0.25 -- sh -c 'echo up; exec sleep 1' > ready &
pid=$!
read line < ready
cat "$MYCONTAINER_CGROUP_PARENT"/*/cpu.max
wait "$pid"
```

```text
25000 100000
```

## Edge cases

- **Don't use floating point.** In a `double`, `0.29 × 100000` is `28999.999999999996`, and truncating it gives `28999`. Split the integer and decimal parts, pad the decimal part with zeros to 3 digits and compute `integer × 100000 + decimal × 100` with integers.
- `0010` is valid and means 10 CPUs: leading zeros don't change the value.
- `--cpu 0.005` would give a 500 µs quota, below the minimum: it's a usage error, not a value to round.
- Throttling doesn't change the exit status: the command ends the same way, it just takes longer.
- The three limit options combine in the same cgroup.

## How to implement it

1. Write a `CPUS` parser that returns the quota in microseconds or an error, using integers only.
2. When preparing the cgroup, if `--cpu` was given, write `"<quota> 100000"` to `cpu.max`, like the other limits.

Nothing changes inside the container: `cpu.max` and `cpu.stat` are already visible in `/sys/fs/cgroup` thanks to the previous stage.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --cpu 1.5 --memory 64m --pids 20 -- cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max
mycontainer run --cpu 0.005 -- true || echo "exit=$?"
EOF
sh harness/run.sh < scenario.sh
```

It must print `150000 100000`, `67108864`, `20` and `exit=125`.

## Debugging

- `28999 100000` with `--cpu 0.29`: you're computing with floating point.
- `write cpu.max: No such file or directory`: the `cpu` controller isn't enabled in the parent; use the cgroup the harness prepares.
- `not throttled` with `--cpu 0.1`: you wrote `cpu.max` in another cgroup or after the command finished.
- `invalid argument` when writing `cpu.max`: the period is missing or the quota is below 1000.

## Acceptance criteria

- `--cpu 0.5` gives `cpu.max` = `50000 100000`.
- CPU counts convert exactly to a quota per 100,000 µs period.
- Without `--cpu`, `cpu.max` is `max 100000`.
- A busy loop under `--cpu 0.1` gets throttled.
- The same loop without `--cpu` is never throttled.
- From outside, the container's cgroup has the `cpu.max`.
- CPU, memory and process limits work together.
- Invalid `--cpu` values exit with 125.
