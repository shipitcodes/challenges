Your processes are isolated, but they still see the host's disk: your working directory, `/home`, `/etc/passwd`. In this stage you give the container a root of its own: a tmpfs with the minimum needed to run programs, which you switch to with `pivot_root` before unmounting the old root.

## Mental model

A Docker container starts on its image's filesystem. Here there are no downloaded images and no registry, so the "base image" comes from the host: its program and library directories (`/usr`, `/bin`, `/lib`...) are mounted **read-only** inside a new root, like a lower layer nobody can modify. Everything else is new and lives in memory (tmpfs), so it disappears with the container.

Two calls do almost all the work:

- [mount(2)](https://man7.org/linux/man-pages/man2/mount.2.html "Mounts a filesystem or, with MS_BIND, makes a directory visible at another path") mounts tmpfs, proc and bind mounts. A _bind mount_ (`MS_BIND`, with `MS_REC` to include submounts) shows an existing directory at another path. To make it read-only you must **remount** it: `MS_BIND | MS_REMOUNT | MS_RDONLY`.
- [pivot_root(2)](https://man7.org/linux/man-pages/man2/pivot_root.2.html "Changes the root of the mount namespace and leaves the old one mounted elsewhere") makes the new root the `/` of the mount namespace and leaves the old one hanging at another path, where you unmount it with `umount2(..., MNT_DETACH)`. Unlike `chroot`, no path leads back to the old root.

```mermaid
---
title: Root construction order
---
flowchart TD
  a[private mounts on /] --> b[tmpfs on a temporary directory]
  b --> c[skeleton: dev etc proc root sys tmp]
  c --> d[system directories: symlink or read-only bind]
  d --> e[new proc, minimal /dev and tmpfs on /tmp]
  e --> f[pivot_root and umount2 of the old root]
  f --> g[chdir to / and execve]
```

## Contract

Everything before still holds. The command now starts in a new root:

- `/` is a new tmpfs with mode `0755` and the working directory is `/`.
- `/` contains exactly: `dev`, `etc` (empty, `0755`), `proc`, `root` (empty, `0700`), `sys` (empty, `0755`) and `tmp`, plus the system directories.
- **System directories.** For each name among `bin`, `sbin`, `lib`, `lib32`, `lib64`, `libx32` and `usr` that exists on the host: if it's a symbolic link on the host, create the same link (same target, for example `bin -> usr/bin`); if it's a directory, mount it with a **read-only** recursive bind. If it doesn't exist, don't create it.
- `/proc` is a new procfs of the container's PID namespace.
- `/dev` is a tmpfs (`0755`) that contains only `full`, `null`, `random`, `urandom` and `zero`, bind-mounted from the host's devices, and the links `fd -> /proc/self/fd`, `stdin -> /proc/self/fd/0`, `stdout -> /proc/self/fd/1` and `stderr -> /proc/self/fd/2`.
- `/tmp` is a tmpfs with mode `1777`.
- After `pivot_root`, the old root is unmounted: `/proc/self/mountinfo` only lists `/`, the system directories, `/proc`, `/dev`, the five devices and `/tmp` (later stages add volumes and mounts under `/sys` and `/proc`).
- Nothing from the host outside those directories is reachable. Whatever the container writes to `/` or `/tmp` disappears when it exits.

Where you prepare the root before `pivot_root` is up to you; if you create a directory on the host to mount it, delete it when the container ends.

## Examples

```sh
mycontainer run -- ls -a / > raw
grep -v -x -e . -e .. -e bin -e sbin -e lib -e lib32 -e lib64 -e libx32 -e usr raw
```

```text
dev
etc
proc
root
sys
tmp
```

The test removes the system directories because they depend on the host (on Debian, `bin`, `lib` and `sbin` are links to `usr`).

```sh
mycontainer run -- sh -c 'for d in /usr /bin; do if mkdir "$d/.mycontainer-probe" 2>/dev/null; then rmdir "$d/.mycontainer-probe"; echo "$d writable"; else echo "$d read-only"; fi; done'
mycontainer run -- ls /dev
```

```text
/usr read-only
/bin read-only
fd
full
null
random
stderr
stdin
stdout
urandom
zero
```

To check that the old root is gone, the test lists the mount points (fifth field of `mountinfo`), without the system directories or the submounts of `/proc` and `/sys`:

```sh
mycontainer run -- cat /proc/self/mountinfo > mountinfo
cut -d' ' -f5 mountinfo | grep -v -e '^/bin' -e '^/sbin' -e '^/lib' -e '^/usr' -e '^/proc/' -e '^/sys/' | sort
```

```text
/
/dev
/dev/full
/dev/null
/dev/random
/dev/urandom
/dev/zero
/proc
/tmp
```

## Edge cases

- **The `umask`.** `mkdir(path, 01777)` with a `022` umask creates `1755`. Fix the mode with `chmod` after creating it, or pass `mode=` in the tmpfs options.
- **Locked flags.** Inside a user namespace, mounts inherited from the host have flags such as `nosuid`, `nodev` or `noexec` locked. A read-only remount that tries to clear them fails with `EPERM`: read the current flags with [statvfs(3)](https://man7.org/linux/man-pages/man3/statvfs.3.html "Returns, among other things, the mount flags of a path") and pass them again together with `MS_RDONLY`.
- **`proc` before dropping the root.** The kernel only allows mounting a procfs inside a user namespace if another fully visible one already exists in the mount namespace. Mount the new `proc` before unmounting the old root.
- **`pivot_root` requirements.** The new root must be a mount point (that's why it's a tmpfs) and must not be shared (that's why mounts are private since the first stage). The `pivot_root(".", ".")` trick, with the working directory in the new root, stacks the old root on top and saves you a directory for it; then `umount2(".", MNT_DETACH)`.
- **Devices.** You can't create nodes with `mknod` inside a user namespace: create empty files and bind-mount the host's devices on top.

## How to implement it

1. In the child, after making mounts private, mount a tmpfs on the directory you chose.
2. Create the skeleton with its modes and replicate the system directories ([mount](ref:mount "Mounting tmpfs, proc and bind mounts") with `MS_BIND | MS_REC`, then the read-only remount).
3. Mount `proc`, the `/dev` tmpfs with its five binds and links, and the `/tmp` tmpfs.
4. Switch roots with [pivot_root](ref:pivot-root "Changing the root of the mount namespace"), unmount the old one and `chdir("/")`.
5. Run the command as before.

- **C**: glibc has no `pivot_root`: use `syscall(SYS_pivot_root, ".", ".")`.
- **Go**: `syscall.Mount`, `syscall.PivotRoot`, `syscall.Unmount(".", syscall.MNT_DETACH)`; `syscall.Statfs` returns the flags in `Flags`. Create directories with `os.Mkdir` and fix the mode with `os.Chmod` (including `os.ModeSticky` for `/tmp`).
- **Rust**: declare `mount`, `umount2` and `syscall` in your `extern "C"` block and use `CString` for paths. `SYS_pivot_root` is 155 on x86_64 and 41 on aarch64. `std::fs::set_permissions` with `Permissions::from_mode` fixes modes.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
printf 'secret\n' > marker
mycontainer run -- sh -c 'pwd; ls /; ls /dev; cat "$1/marker" 2>/dev/null || echo "workspace hidden"' sh "$PWD"
EOF
sh harness/run.sh < scenario.sh
```

## Debugging

- `mount proc: Operation not permitted`: you mounted `proc` after unmounting the old root, or the host has masked `/proc` paths (the harness warns about it).
- `remount ro: Operation not permitted`: you dropped a locked flag; pass the ones from `statvfs` again.
- `pivot_root: Invalid argument`: the new root isn't a mount point, or some mount is still shared.
- `/tmp` shows up as `drwxr-xr-t`: you created it with `mkdir` and the `umask` ate permissions, instead of mounting a tmpfs there with `mode=1777`.
- `old-root-unmounted` shows paths like `/.oldroot/...`: you forgot the `umount2`.
- `sh: not found` inside the container: the system directories are missing, or you replicated `bin -> usr/bin` as an empty directory.

## Acceptance criteria

- `/` contains `dev`, `etc`, `proc`, `root`, `sys`, `tmp` and the system directories.
- The workspace and other host files aren't reachable.
- System directories from the host are read-only.
- `/` and `/tmp` are writable and disappear with the container.
- `/etc` is `0755`, `/root` is `0700` and `/tmp` is `1777`.
- `/dev` has `full`, `null`, `random`, `urandom`, `zero` and the `fd` links.
- `/proc` is mounted in the new root and the working directory is `/`.
- After `pivot_root` only the container's mounts remain.
