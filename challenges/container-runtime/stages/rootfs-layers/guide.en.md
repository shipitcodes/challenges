Your container has a root of its own, but it's empty: only the host's programs, read-only. A real image adds its own files in **layers**, and data that must outlive the container comes in through **volumes**. In this stage you implement both.

## Mental model

An OCI image (Docker's) is an ordered list of layers. Each layer is a file tree with the changes relative to the previous one: new files, replaced files and deleted files. A deletion can't be expressed "with a file that isn't there", so the [OCI layer specification](https://github.com/opencontainers/image-spec/blob/main/layer.md#whiteouts "Defines how a layer deletes files from lower layers with .wh. markers") uses **whiteouts**:

- `.wh.NAME` in a directory deletes `NAME` from the lower layers.
- `.wh..wh..opq` in a directory makes it **opaque**: it hides everything the lower layers had inside, and only what this layer brings remains.

Docker usually combines layers with overlayfs. Here you do something simpler and portable: you **copy** each layer, in order, into the root tmpfs. Layers are already-extracted directories (not tar files): the tests create them with `mkdir` and `printf`.

```mermaid
---
title: How layers combine
---
flowchart BT
  base["base: the host's /usr, /bin... (read-only)"] --> l1["--layer l1: etc/version = v1, etc/a"]
  l1 --> l2["--layer l2: etc/version = v2, etc/.wh.a"]
  l2 --> root["final root: etc/version = v2 (no etc/a)"]
  vol["--volume data:/data"] -.->|mounted on top at the end| root
```

A volume is something else: a bind mount of a host directory inside the container. It isn't copied; whatever the container writes there shows up on the host.

## Contract

**`--layer DIR`** (repeatable). `DIR` is an existing directory (relative paths are resolved from `mycontainer`'s working directory). Layers are applied in command-line order, the first one at the bottom, after the skeleton and the system directories and before mounting `/proc`, `/dev`, `/tmp` and the volumes. For each directory of the layer, walked top-down:

1. If it contains `.wh..wh..opq`, delete all the content that directory already had in the root.
2. For each `.wh.NAME`, delete `NAME` from the root (file, link or whole directory); if it doesn't exist, nothing happens.
3. Copy the remaining entries. Markers are never copied and, since they're applied first, they only affect earlier layers.

Copy rules:

- **Directory**: created if missing; if something else was there, it's replaced. It takes the layer's permissions.
- **Regular file**: replaces whatever was there; copies content and permissions (user, group and other `rwx`).
- **Symbolic link**: replaces whatever was there and points to the same target, without following it.
- Any other type (FIFO, socket, device) is an error.
- Everything is owned by root inside the container. Timestamps are not part of the contract.
- The layer directory on the host is never modified.

A layer can't touch the reserved names at the root: `bin`, `sbin`, `lib`, `lib32`, `lib64`, `libx32`, `usr`, `dev`, `proc`, `sys` and `tmp`. An entry or a whiteout with those names at the layer's root, or a `.wh..wh..opq` at the layer's root, is an error.

**`--volume HOST:PATH[:ro]`** (repeatable).

- `HOST` is an existing directory (relative to `mycontainer`'s working directory) and contains no `:`.
- `PATH` is absolute, not `/`, with no empty, `.` or `..` components, and its first component isn't a reserved name.
- The only valid suffix is `:ro`.
- It's mounted with a recursive bind after the layers (it hides whatever a layer had at that path); if `PATH` doesn't exist it's created, with its parents. Without a suffix it's read-write; with `:ro`, read-only.

Any invalid layer or volume exits with 125 and `error:` on stderr, without running the command.

## Examples

```sh
mkdir -p l1/etc l2/etc
printf 'v1\n' > l1/etc/version
printf 'only in l1\n' > l1/etc/a
printf 'v2\n' > l2/etc/version
printf 'only in l2\n' > l2/etc/b
mycontainer run --layer l1 --layer l2 -- sh -c 'cat /etc/version; ls /etc'
mycontainer run --layer l2 --layer l1 -- cat /etc/version
```

```text
v2
a
b
version
v1
```

An opaque directory hides what's below, but keeps what its own layer brings:

```sh
mkdir -p l1/srv/www l2/srv/www
printf 'old\n' > l1/srv/www/old.html
printf 'keep\n' > l1/srv/keep
: > l2/srv/www/.wh..wh..opq
printf 'new\n' > l2/srv/www/index.html
mycontainer run --layer l1 --layer l2 -- find /srv > found
sort found
```

```text
/srv
/srv/keep
/srv/www
/srv/www/index.html
```

A volume shares data with the host; with `:ro` the container can't write:

```sh
mkdir data ro
printf 'from host\n' > data/in.txt
mycontainer run --volume "$PWD/data:/data" -- sh -c 'cat /data/in.txt; echo "from container" > /data/out.txt'
cat data/out.txt
mycontainer run --volume "$PWD/ro:/data:ro" -- sh -c 'if echo x > /data/new 2>/dev/null; then echo writable; else echo read-only; fi'
```

```text
from host
from container
read-only
```

## Edge cases

- Order matters inside a layer too: if a layer brings both `.wh.x` and `x`, the result has that layer's `x`.
- A file in a lower layer can become a directory in an upper one, and a directory a symbolic link: delete the previous entry entirely before creating the new one.
- Fix permissions with `chmod` after creating each file or directory: the `umask` must not alter them.
- Volumes are mounted after the layers are copied, so whatever a layer puts in `/data` stays hidden under `--volume ...:/data`.
- Validate layers and volumes before creating the container: usage errors must not leave half-started processes.

## How to implement it

1. While parsing options, turn every `DIR` and `HOST` into an absolute path and check that they're directories: after `pivot_root` you can't see them anymore.
2. Write a recursive function `apply(source, destination, is_root)` that follows the three steps above. [Read directories](ref:read-dir "Listing the entries of a directory") and [read links](ref:read-link "Getting a symbolic link's target without following it") with `lstat`, not `stat`, so links aren't followed.
3. Call it for each layer on the root tmpfs.
4. At the end of the construction, for each volume: create the path and mount with `MS_BIND | MS_REC`; with `:ro`, remount read-only keeping the locked flags, as in the previous stage.

- **C**: `opendir`/`readdir`, `lstat`, `readlink`/`symlink`, and copy with `read`/`write`. Watch out for large stack variables if you use `clone()`: the child's stack is the one you reserved.
- **Go**: `os.ReadDir`, `os.Lstat`, `os.Readlink`, `os.Symlink`, `os.RemoveAll` and `os.WriteFile` followed by `os.Chmod`.
- **Rust**: `std::fs::read_dir`, `symlink_metadata`, `read_link`, `std::os::unix::fs::symlink`, `remove_dir_all`, `copy` and `set_permissions`.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mkdir -p base/etc base/app
printf 'NAME=demo\n' > base/etc/os-release
printf '#!/bin/sh\necho "hello from the image"\n' > base/app/hello
chmod 755 base/app/hello
mycontainer run --layer base -- sh -c 'cat /etc/os-release; /app/hello'
EOF
sh harness/run.sh < scenario.sh
```

## Debugging

- `.wh.a` shows up inside the container: you copied the markers instead of interpreting them.
- A whiteout deletes the file from its own layer: you applied the markers after copying.
- `/app/hello: Permission denied`: you lost the execute bit (the `umask`, or a copy without permissions).
- The layer file changed on the host: you bind-mounted the layer instead of copying it.
- `layer is not a directory` with a valid relative path: you resolved the path after changing directories.
- A `:ro` volume allows writes: the bind happened, but the read-only remount is missing.

## Acceptance criteria

- A layer's files and programs appear in the container.
- Later layers override earlier ones; the rest merges.
- A `.wh.NAME` whiteout deletes `NAME` from lower layers.
- A whiteout removes a whole directory, and a later layer can recreate it.
- An opaque marker hides lower contents of its directory only.
- An upper entry replaces a lower entry of a different type.
- Permission bits and symlinks are preserved.
- Changes inside the container don't modify the layer on the host.
- `--volume` shares a host directory read-write.
- A `:ro` volume is read-only and hides the layer content at its path.
- Invalid layers and volumes exit with 125.
