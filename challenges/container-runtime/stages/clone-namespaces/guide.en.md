This is where the challenge starts. By the end of the stage, `mycontainer run -- COMMAND` runs `COMMAND` as PID 1 of its own process tree, with its own hostname, its own mounts and a root user that, seen from the host, is you.

## How your program is tested

`mycontainer` is a CLI: it doesn't read stdin. Each test sends the harness (`sh harness/run.sh`) a **scenario**, a POSIX `sh` script that calls `mycontainer` the way you would in a terminal, and compares exactly what the scenario prints and its exit status. For example, this scenario:

```sh
mycontainer run -- /bin/sh -c 'echo "pid=$$"'
```

must print `pid=1` and exit with 0. The harness:

- puts your binary `.shipcode/app` on `PATH` as `mycontainer`;
- checks that the environment can create containers (if it can't, it explains why with `error: harness:` lines and the test fails);
- runs the scenario with `sh -e` in an empty temporary directory, with `LC_ALL=C` and stdin `/dev/null`.

Under `sh -e`, if `mycontainer` exits with a non-zero status outside an `||` or an `if`, the scenario stops with that status. That's why error tests are written as `mycontainer run ... || echo "exit=$?"`. Every `shipcode test` also re-runs the tests of the earlier stages.

The starter builds and recognizes the subcommand, but `run` exits with `error: implementa ...` and code 1: every test fails on purpose until you implement it. You need an environment that can create namespaces; the "Requirements" section of the README lists the options (Docker with `--privileged` is the simplest).

## Mental model

A namespace wraps a global kernel resource so that a group of processes sees its own copy. [clone(2)](https://man7.org/linux/man-pages/man2/clone.2.html "Creates a child process; the CLONE_NEW* flags place it in new namespaces") and [unshare(2)](https://man7.org/linux/man-pages/man2/unshare.2.html "Moves the calling process out of the namespaces you name and creates new ones") take `CLONE_NEW*` flags. This stage uses five:

- `CLONE_NEWUSER` ([user namespace](https://man7.org/linux/man-pages/man7/user_namespaces.7.html "Isolates UIDs, GIDs and capabilities: you can be root inside without being root outside")): its own user and group IDs.
- `CLONE_NEWPID` ([PID namespace](https://man7.org/linux/man-pages/man7/pid_namespaces.7.html "Its own PID tree; the first process is PID 1")): a process tree that starts at 1.
- `CLONE_NEWNS`: its own copy of the mount table.
- `CLONE_NEWUTS`: its own hostname.
- `CLONE_NEWIPC`: its own System V message queues and shared memory.

**The user namespace comes first.** Without root, the kernel only lets a process create the other namespaces if it has `CAP_SYS_ADMIN` in its user namespace, and creating a new one gives you every capability _inside_ it. If you pass `CLONE_NEWUSER` together with the other flags in a single call, the kernel creates the user namespace first and the others belong to it. That's why the same code works with and without root.

**A new user namespace has no IDs.** The child shows up as `nobody` (65534) until someone writes `/proc/PID/uid_map` and `/proc/PID/gid_map`. Each line is `ID-inside ID-outside count`. Here you map a single ID: `0 U 1` and `0 G 1`, where U and G are the effective UID and GID of `mycontainer`. Before `gid_map` you must write `deny` to `/proc/PID/setgroups`: an unprivileged process can't write `gid_map` otherwise, and doing it always keeps the behavior identical with or without root.

**PID 1 is the first process in the namespace.** `CLONE_NEWPID` places the _child_ in the new PID namespace; with `unshare(CLONE_NEWPID)` the caller stays outside and only its later children go in.

**`/proc` has to be mounted again.** A procfs shows the processes of the PID namespace of whoever mounted it. If the container keeps the host's `/proc`, `echo $$` says 1 but `/proc/1` is the host's init. Before mounting anything, mark every mount as private (`MS_REC | MS_PRIVATE` on `/`) so nothing propagates to the host.

Since the maps are written from outside, parent and child coordinate through a pipe:

```mermaid
---
title: Starting a container
---
sequenceDiagram
  participant P as mycontainer (parent, on the host)
  participant C as child (PID 1 in new namespaces)
  P->>C: clone(CLONE_NEWUSER | CLONE_NEWPID | ... | SIGCHLD)
  Note over C: blocked reading the pipe
  P->>P: writes setgroups, uid_map and gid_map
  P->>C: writes one byte to the pipe
  C->>C: private mounts, new proc, sethostname
  C->>C: execve(COMMAND) with the clean environment
  C-->>P: exits
  P->>P: waitpid and exit with the same status
```

## Contract

**Command line.** `mycontainer run [OPTIONS] [--] COMMAND [ARG...]`

- Options are read up to `--` (which is consumed) or up to the first argument that doesn't start with `-`. What follows is the command and its arguments, unchanged, even if they start with `-`.
- An option that takes a value takes the next argument as is, even if it starts with `-`. There's no `--option=value` form.
- This stage's option: `--hostname NAME`, 1 to 63 characters among letters, digits, `-` and `.`, starting with a letter or digit. Default: `container`. Later stages add options; anything else is an error.

**Inside the container.**

- New user, PID, mount, UTS and IPC namespaces (the memory-cgroup and network-namespace stages add cgroup and network).
- `uid_map` = `0 U 1`, `gid_map` = `0 G 1` and `setgroups` = `deny`.
- The command is PID 1, with every mount private and a new procfs on `/proc`.
- The hostname is `NAME`.
- The environment is exactly `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`, `HOME=/root` and `HOSTNAME=<hostname>`; nothing from `mycontainer`'s environment reaches the container.
- If `COMMAND` contains no `/`, it's looked up in that `PATH`, in order: the first executable regular file wins.
- stdin, stdout and stderr are inherited. `mycontainer` never writes to stdout.
- In this stage the container still sees the host filesystem; the working directory becomes part of the contract in the pivot-root stage.

**`mycontainer`'s exit status.** `mycontainer` waits for PID 1. When PID 1 ends, the kernel kills the rest of the container's processes.

- The command's exit status; if signal N killed it, 128 + N.
- 127 if the command doesn't exist (including an absolute path that doesn't exist); 126 if it exists but can't be executed.
- 125 for usage errors or runtime failures: missing subcommand, unknown subcommand, missing command (`run` or `run --` alone), unknown option, option without a value or invalid hostname.
- For 125, 126 and 127, write a message starting with `error:` to stderr.

## Examples

```sh
before=$(uname -n)
mycontainer run --hostname box -- uname -n
mycontainer run --hostname web-01.local -- cat /proc/sys/kernel/hostname
if [ "$(uname -n)" = "$before" ]; then echo "host hostname unchanged"; fi
```

```text
box
web-01.local
host hostname unchanged
```

The ID maps are compared with your real UID, so the test works with and without root:

```sh
mycontainer run -- id -u
mycontainer run -- cat /proc/self/uid_map > uid_map
if [ "$(tr -s ' ' < uid_map)" = " 0 $(id -u) 1" ]; then echo "uid_map: 0 -> your uid"; fi
```

```text
0
uid_map: 0 -> your uid
```

Arguments, stdin and stderr pass through unchanged, and options after `--` belong to the command:

```sh
printf 'from stdin\n' | mycontainer run -- sh -c 'read line; printf "%s|%s|%s\n" "$line" "$1" "$2"' sh 'two words' '*'
mycontainer run -- sh -c 'echo "$1"' sh --hostname
mycontainer run -- sh -c 'exit 7' || echo "exit=$?"
mycontainer run -- no-such-command || echo "exit=$?"
```

```text
from stdin|two words|*
--hostname
exit=7
exit=127
```

## How to implement it

1. Parse the options and validate everything **before** creating the child: usage errors must not leave half-started processes behind.
2. Create a pipe and [the child](ref:spawn-in-namespaces "Creating the child inside the new namespaces") with the five flags plus `SIGCHLD` (so you can wait for it with `waitpid`). The child closes its copy of the write end and blocks reading; that way, if the parent dies, the child gets end-of-file and exits.
3. The parent writes `deny` to `/proc/PID/setgroups`, then both maps, and releases the child by writing to the pipe.
4. The child makes the mounts private, mounts `proc` on `/proc`, sets the hostname, prepares the environment, looks up the command and [runs it](ref:exec-command "Replacing the process with the command and the given environment"). If `execve` fails, it prints the error and exits with 127 (`ENOENT`) or 126 (anything else).
5. The parent waits for the child and translates [its status](ref:wait-status "How to tell a normal exit from a death by signal"): normal exit code or 128 + signal.

Per language:

- **C**: [clone()](https://man7.org/linux/man-pages/man2/clone.2.html "Creates the child, with its own stack and the CLONE_NEW* flags") needs a stack for the child (for example, 1 MiB from `mmap`) and takes the address of its _end_. `execvp` searches with the current process's `PATH`, not the one in the environment you pass: call `clearenv` and `setenv` first, or search yourself.
- **Go**: the Go runtime has several threads and `CLONE_NEWUSER` requires a single-threaded process. The pattern is to re-run your binary: `exec.Command("/proc/self/exe", <internal argument>)` with `SysProcAttr.Cloneflags`, `UidMappings`, `GidMappings` and `GidMappingsEnableSetgroups: false`. Go writes the maps and `deny` for you before the child starts. Detect child mode with an internal first argument and pass the configuration through a pipe in `ExtraFiles` or an environment variable. To run the command use [syscall.Exec](https://pkg.go.dev/syscall#Exec "Replaces the process with the command, using the environment you give it"); `exec.LookPath` would use the process's `PATH`, not the container's.
- **Rust**: `std` doesn't expose `clone` or `unshare`; declare them in an [extern "C"](https://doc.rust-lang.org/reference/items/external-blocks.html "Declaring libc functions that std doesn't expose") block. Your program has a single thread, so `syscall(SYS_clone, flags | SIGCHLD, 0, 0, 0, 0)` behaves like a `fork` with namespaces (SYS_clone is 56 on x86_64 and 220 on aarch64). To run the command, `Command::new(path).env_clear().env(...)` and [exec](https://doc.rust-lang.org/std/os/unix/process/trait.CommandExt.html#tymethod.exec "Replaces the process with the command; it only returns on failure").

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --hostname box -- sh -c 'echo "pid=$$ host=$(uname -n) uid=$(id -u)"'
EOF
sh harness/run.sh < scenario.sh   # after building with the shipcode.yml build command
```

It must print `pid=1 host=box uid=0`. The single quotes matter: with double quotes, the scenario's shell would expand `$$`, not the container's.

## Debugging

- `write /proc/PID/uid_map: Operation not permitted`: without root you can only map your own UID, in a single line; `gid_map` requires writing `deny` to `setgroups` first. If the harness already printed `error: harness:`, the environment is the problem (for example, Ubuntu's AppArmor restriction).
- `clone`/`unshare` failing with `EINVAL` in Go: you called `unshare(CLONE_NEWUSER)` from a multithreaded process; use `SysProcAttr`.
- `pid=1`, but `/proc/1/comm` isn't `sh` or `/proc` lists many processes: you didn't mount a new procfs.
- The test hangs: the child waits on the pipe and nobody closes the write end, or the parent waits for the child before releasing it.
- `env` shows `MYCONTAINER_CGROUP_PARENT` or other variables: you didn't clean the environment.
- `exit=1` instead of `exit=7`: you're returning "failed" instead of the child's status.
- You see `pid=4027` or similar: `$$` was expanded outside the container (check the quotes).

## Acceptance criteria

- The command runs as PID 1 in its own PID namespace.
- `--hostname` changes the container hostname but not the host's.
- Without `--hostname` the hostname is `container`.
- Root inside maps to your UID and GID; `setgroups` is `deny`.
- IPC, mount, PID, user and UTS namespaces differ from the host's.
- `/proc` inside shows only the container's processes.
- `mycontainer` exits with the command's exit status.
- A command that doesn't exist exits with 127.
- A file that can't be executed exits with 126.
- Arguments, stdin, stdout and stderr pass through unchanged.
- The command gets a clean environment: `PATH`, `HOME` and `HOSTNAME`.
- Usage errors exit with 125 and report `error:` on stderr.
