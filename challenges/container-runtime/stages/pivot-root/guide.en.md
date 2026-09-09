## Secure Rootfs Transition: pivot_root

Modern container runtimes use the `pivot_root` system call rather than legacy `chroot` to securely isolate the container's filesystem without escape vectors.

### Mental Model: The 4-Step pivot_root Recipe

1. `"bind:<rootfs>"`: Bind mounts new root on top of itself to ensure it is a valid mount point.
2. `"pivot_root"`: Swaps current rootfs with new root.
3. `"umount-old-root"`: Unmounts old host root to prevent container escape.
4. `"mount:proc:/proc"`: Mounts fresh `/proc` filesystem reflection for the PID namespace.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "root-plan"` and `rootfs`. Generate the execution plan in `steps`.

#### Input Format

```json
{
  "op": "root-plan",
  "rootfs": "/containers/r"
}
```

#### Output Format

```json
{
  "steps": [
    "bind:/containers/r",
    "pivot_root",
    "umount-old-root",
    "mount:proc:/proc"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Validate**: Verify `rootfs` is an absolute path.
2. **Assemble steps**:
   - `"bind:" + rootfs`
   - `"pivot_root"`
   - `"umount-old-root"`
   - `"mount:proc:/proc"`
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Emits the 4 canonical pivot_root steps in order.
- ✅ Requires absolute rootfs paths.
