The container already sees only its own things, but it can still eat all the memory and create processes without end. Namespaces decide what a process _sees_; **cgroups** decide how much it can _use_. In this stage every container gets its own cgroup v2 with a memory limit and a process limit.

## Mental model

[cgroups v2](https://docs.kernel.org/admin-guide/cgroup-v2.html "Kernel documentation: single hierarchy, controllers and interface files") is a directory tree mounted on `/sys/fs/cgroup`. Each directory is a group of processes; its files are the interface:

- `mkdir` creates a cgroup and `rmdir` removes it (only once it has no processes).
- Writing a PID to `cgroup.procs` moves that process (with all its threads) into the group. Its children are born there.
- A controller (`memory`, `pids`, `cpu`) is only available in a cgroup if its parent enabled it in `cgroup.subtree_control`. The harness already prepared such a parent and gives you its path in `MYCONTAINER_CGROUP_PARENT`.
- `memory.max`: memory cap in bytes. Above it, the kernel tries to reclaim memory and, if it can't, the **OOM killer** sends `SIGKILL` to the process using the most. Hence the famous exit code 137 (128 + 9).
- `pids.max`: cap on tasks (processes _and threads_). At the cap, `fork` and `clone` fail with `EAGAIN`; nobody dies.

```mermaid
---
title: Cgroups of one test run
---
flowchart TD
  parent["MYCONTAINER_CGROUP_PARENT (created by the harness)"] --> c1["mycontainer-4121: memory.max = 33554432"]
  parent --> c2["mycontainer-4130: pids.max = 16"]
  c1 --> p1[container PID 1 and its children]
  c2 --> p2[the other container's PID 1]
```

With a [cgroup namespace](https://man7.org/linux/man-pages/man7/cgroup_namespaces.7.html "Makes a cgroup look like the root of the tree to the processes in the namespace") the container sees its own cgroup as the root: `/proc/self/cgroup` says `0::/` and, by mounting cgroup2 inside, it sees its own limits in `/sys/fs/cgroup`. The namespace's root is the cgroup the process is in **when it creates** the namespace, so you first move it into the container's cgroup and then create the namespace.

## Contract

Everything before still holds. From this stage on:

- `mycontainer` reads `MYCONTAINER_CGROUP_PARENT`: the absolute path of a cgroup v2 with `memory`, `pids` and `cpu` enabled in its `cgroup.subtree_control`. If it's unset or empty, exit with 125 and `error:`.
- **Every** container, with or without limits, gets a new cgroup inside that parent, with a name that doesn't clash with another running container's (for example, `mycontainer-<PID of mycontainer>`).
- Before the command starts, `mycontainer` writes the requested limits and moves the container's PID 1 (its PID as seen from the host) by writing it to `cgroup.procs`.
- `--memory SIZE` writes `memory.max` in bytes and, if the file `memory.swap.max` exists, writes `0` to it so the limit can't be dodged through swap.
- `--pids N` writes `pids.max`.
- Without options, the limits keep their initial value: `max`.
- Inside, the container has a new cgroup namespace rooted at its cgroup (`/proc/self/cgroup` is `0::/`) and cgroup2 mounted **read-only** on `/sys/fs/cgroup`.
- When the container ends, for whatever reason, `mycontainer` removes its cgroup before exiting.

**Values.**

- `SIZE` is digits with an optional `k`, `m` or `g` suffix, upper or lower case, that multiplies by 1024, 1024² or 1024³. The result must be at least `6m` (6,291,456 bytes, Docker's minimum) and fit in a signed 64-bit integer. No decimals or signs.
- `N` is an integer from 1 to 4,194,304.
- An invalid value exits with 125 and `error:` without creating the container.
- The kernel rounds `memory.max` down to a multiple of the page size; the tests use multiples of 4096.

## Examples

```sh
mycontainer run --memory 64m --pids 32 -- cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max
mycontainer run -- cat /proc/self/cgroup
```

```text
67108864
32
0::/
```

`dd` with a 64 MiB block reserves that buffer and fills it. With a 32 MiB limit, the OOM killer kills it; `sh` survives and sees the 137:

```sh
mycontainer run --memory 32m -- sh -c 'dd if=/dev/zero of=/dev/null bs=67108864 count=1 2>/dev/null; echo "dd exit=$?"'
mycontainer run --memory 32m -- dd if=/dev/zero of=/dev/null bs=67108864 count=1 2>/dev/null || echo "exit=$?"
```

```text
dd exit=137
exit=137
```

In the second case `dd` is PID 1, so `mycontainer` exits with 137. The tests also look from outside while the container runs:

```sh
mkfifo ready
mycontainer run --memory 48m --pids 20 -- sh -c 'echo up; exec sleep 2' > ready &
pid=$!
read line < ready
for d in "$MYCONTAINER_CGROUP_PARENT"/*/; do
  cat "$d/memory.max" "$d/pids.max"
  echo "processes: $(( $(wc -l < "$d/cgroup.procs") ))"
done
wait "$pid"
echo "cgroups left: $(( $(find "$MYCONTAINER_CGROUP_PARENT" -type d | wc -l) - 1 ))"
```

```text
50331648
20
processes: 1
cgroups left: 0
```

With `--pids 16`, a `sh` that tries to start 30 background processes fails creating the 16th (`sh` counts as one), and the scenario prints `fork refused`; with `--pids 64` it starts all of them.

## Edge cases

- **Threads.** `pids.max` counts threads. Moving a process into a cgroup never fails because of the limit, but creating new tasks does. In Go, the child you re-run has several threads and may need another one while it waits; the tests use limits of at least 16, but keep it in mind for your own experiments.
- **Cgroup namespace order.** If you request `CLONE_NEWCGROUP` in the same `clone` as the other namespaces, its root will be the harness's cgroup and `/proc/self/cgroup` will show a path. Create the namespace with `unshare(CLONE_NEWCGROUP)` in the child **after** the parent moved it (that is, after reading the pipe).
- **Cleanup.** Right after PID 1 exits, `rmdir` can fail with `EBUSY` for an instant while the kernel finishes emptying the group: retry for a few milliseconds. Remove the cgroup also when the command doesn't exist or the OOM killer killed PID 1.
- **Read-only.** Inside, `/sys/fs/cgroup` is read-only: the container can't raise its own limits.
- If the parent can't prepare the cgroup (for example, `mkdir` fails), kill the child, wait for it and exit with 125.

## How to implement it

1. Validate `--memory` and `--pids` while parsing options and read `MYCONTAINER_CGROUP_PARENT`.
2. In the parent, after creating the child and writing the ID maps: create the cgroup directory, [write](ref:write-file "Writing a value to a cgroup interface file") the limits and the child's PID to `cgroup.procs`, and only then release the child.
3. In the child, after reading the pipe: [unshare(CLONE_NEWCGROUP)](ref:unshare-cgroup "Creating the cgroup namespace once inside the container's cgroup"); while building the root, create `/sys/fs/cgroup` and mount `cgroup2` there with `MS_RDONLY | MS_NOSUID | MS_NODEV | MS_NOEXEC`.
4. In the parent, after `waitpid`: remove the directory, retrying on `EBUSY`.

- **Go**: `unshare` only affects the calling thread. Pin the main thread with `runtime.LockOSThread()` in an `init()` function and do the `unshare`, the cgroup2 mount and `syscall.Exec` on that same thread.
- **C** and **Rust**: the child is single-threaded, so calling `unshare` after reading the pipe is enough.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --memory 32m --pids 16 -- sh -c 'cat /proc/self/cgroup /sys/fs/cgroup/memory.max /sys/fs/cgroup/pids.max'
echo "parent: $MYCONTAINER_CGROUP_PARENT"
EOF
sh harness/run.sh < scenario.sh
```

## Debugging

- `MYCONTAINER_CGROUP_PARENT is not set` outside the harness: run it through `sh harness/run.sh`, or export the path of a delegated cgroup.
- `/proc/self/cgroup` shows `0::/shipcode-run-.../mycontainer-...`: you created the cgroup namespace before moving the process.
- `mount cgroup2: Operation not permitted`: the cgroup namespace doesn't belong to the container's user namespace; create it from inside, with `unshare`.
- `dd exit=0` with `--memory 32m`: you didn't write `memory.max`, moved the process to another cgroup, or the limit leaks through swap.
- `cgroups left: 1`: you don't remove the cgroup, or you try before the container ends.
- `write cgroup.procs: Permission denied` without root: the parent must be delegated to your user; the harness takes care of it if you follow its instructions.

## Acceptance criteria

- The container sees its `memory.max` and `pids.max`.
- Without flags, both limits are `max`.
- Sizes accept bytes and the `k`, `m` and `g` suffixes.
- The container sees itself as the root of a read-only cgroup tree.
- From outside there's one cgroup with the limits, removed at exit.
- Exceeding `memory.max` kills the process that allocates (137).
- If PID 1 is the one killed, `mycontainer` exits with 137.
- The same allocation succeeds with a larger limit.
- `pids.max` refuses new processes beyond the limit.
- Two containers running at once get separate cgroups.
- The cgroup is removed even if the command fails or is killed.
- Invalid `--memory` and `--pids` values exit with 125.
