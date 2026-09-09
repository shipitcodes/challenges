## Linux Namespaces (Clone Flags)

Containers in Linux are regular processes isolated via **Namespaces**. When spawning a container process via the `clone()` syscall, specific bit flags isolate kernel subsystems.

### Mental Model: Mapping Subsystems to Kernel Constants

Each isolated subsystem corresponds to a Linux kernel flag:

- `"pid"` -> `"CLONE_NEWPID"` (Process ID isolation; container sees itself as PID 1).
- `"uts"` -> `"CLONE_NEWUTS"` (Host and domain name isolation).
- `"mount"` -> `"CLONE_NEWNS"` (Mount point tree isolation).
- `"ipc"` -> `"CLONE_NEWIPC"` (System V IPC and POSIX message queues).
- `"net"` -> `"CLONE_NEWNET"` (Network devices, routing tables, and ports).
- `"user"` -> `"CLONE_NEWUSER"` (UID and GID mappings).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "clone-flags"` and a list of `namespaces`. Output the corresponding `flags` array in arrival order.

#### Input Format

```json
{
  "op": "clone-flags",
  "namespaces": ["pid", "uts", "mount"]
}
```

#### Output Format

```json
{
  "flags": ["CLONE_NEWPID", "CLONE_NEWUTS", "CLONE_NEWNS"]
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Check `op === "clone-flags"` and valid array.
2. **Lookup flags**: Map each string to its corresponding `CLONE_NEW*` constant.
3. **Handle invalid namespaces**: Exit non-zero with stderr `error` on unknown strings.
4. **Emit output**: Print JSON with `flags`.

### Acceptance Criteria

- ✅ Correctly translates all 6 Linux namespace types.
- ✅ Preserves input order.
- ✅ Rejects unknown namespaces.
