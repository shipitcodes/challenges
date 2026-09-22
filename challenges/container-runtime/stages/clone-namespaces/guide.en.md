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

## Starting and checking progress

Open your language starter’s README. From its root, execute the `build` command in `shipcode.yml` if present, then `run`. The scaffold is intentionally unfinished and initially reports missing implementation. After developing this stage, run `shipcode test`; preserve earlier stages’ behavior and use `shipcode submit` after passing.

You may use a JSON library for the input/output envelope, but not to implement the project’s algorithm. If your language has no built-in JSON support, document the dependency and update the shipcode.yml build command; verify installation in a clean directory.

Snippets using `Math`, `.shift()`, or similar notation illustrate algorithm ideas; they do not require JavaScript. Adapt them to your language. A byte is not always a character: count bytes in binary formats and specify the encoding.
