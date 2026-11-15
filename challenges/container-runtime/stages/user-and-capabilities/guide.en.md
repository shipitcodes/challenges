Your runtime already isolates, builds the root, sets limits and separates the network. The security question remains: what can the container's root do? In this stage you reduce its capabilities to Docker's set, prevent it from gaining new privileges, protect `/proc/sys` and check with real files that root inside is you outside.

## Mental model

[Capabilities](https://man7.org/linux/man-pages/man7/capabilities.7.html "Split root's powers into about 40 independent units") split root's power into units: `CAP_CHOWN`, `CAP_NET_ADMIN`, `CAP_SYS_ADMIN`... Each process has five sets, visible in `/proc/self/status`:

- `CapEff` (effective): the ones the kernel checks right now.
- `CapPrm` (permitted): the ceiling for the effective ones.
- `CapInh` and `CapAmb` (inheritable and ambient): the ones that can pass to a new program through `execve`.
- `CapBnd` (_bounding set_): the absolute limit of what the process and its descendants can ever have.

Your container is root in its user namespace and, so far, has **every** capability. But they only apply to resources of that namespace (its mounts, its network, its hostname), never to the host: that's why it can mount its own tmpfs and can't load kernel modules. Still, each capability opens kernel code an attacker could use, so Docker keeps only 14.

On `execve` as UID 0, the kernel treats the program as if it had every file capability, limited by the _bounding set_. So reducing the bounding set is enough: the command starts with `CapPrm` = `CapEff` = `CapBnd`. Also, [no_new_privs](https://docs.kernel.org/userspace-api/no_new_privs.html "A flag that stops execve from granting new privileges through setuid or file capabilities") prevents a setuid executable, or one with file capabilities, from granting more privileges later.

About users: with the `0 U 1` map, what root creates inside belongs to your UID on the host, and your files look like root's inside. If you run `mycontainer` as root, U is 0 and the container's root _is_ the host's root as far as file permissions go (though without capabilities on the host). Real runtimes avoid that with subordinate ranges (`/etc/subuid` and `newuidmap`); that's not needed here, but it's why `/proc/sys`, whose parameters are mostly global, is read-only.

## Contract

Everything before still holds. Before running the command (with and without `--init`):

- The command starts with `CapInh` = 0, `CapAmb` = 0 and `CapPrm` = `CapEff` = `CapBnd` = S, and with `NoNewPrivs` = 1.
- By default, S is Docker's set: `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `FSETID`, `KILL`, `SETGID`, `SETUID`, `SETPCAP`, `NET_BIND_SERVICE`, `NET_RAW`, `SYS_CHROOT`, `MKNOD`, `AUDIT_WRITE` and `SETFCAP`, that is, `00000000a80425fb`.
- `--cap-add NAME` and `--cap-drop NAME` are repeatable. `NAME` is one of the 41 capabilities from `CAP_CHOWN` (0) to `CAP_CHECKPOINT_RESTORE` (40), case-insensitive, with or without the `CAP_` prefix, or `ALL`. Any other name, or the option without a value, exits with 125.
- Computation, regardless of command-line order:
  1. S starts as the default set;
  2. if there's any `--cap-drop ALL`, S becomes empty;
  3. if there's any `--cap-add ALL`, S becomes every capability the kernel knows (0 to `/proc/sys/kernel/cap_last_cap`);
  4. every named `--cap-drop` is removed;
  5. every named `--cap-add` is added.
     Capabilities the kernel doesn't know are ignored.
- `/proc/sys` is read-only inside the container.

The hexadecimal values are bit masks: capability number n is worth 2ⁿ. For example, removing `CHOWN` (bit 0) and `NET_RAW` (bit 13) and adding `NET_ADMIN` (bit 12) to `a80425fb` gives `a80415fa`.

## Examples

```sh
mycontainer run -- grep -e '^Cap' -e '^NoNewPrivs' /proc/self/status
```

```text
CapInh:	0000000000000000
CapPrm:	00000000a80425fb
CapEff:	00000000a80425fb
CapBnd:	00000000a80425fb
CapAmb:	0000000000000000
NoNewPrivs:	1
```

```sh
mycontainer run --cap-drop CHOWN --cap-drop net_raw --cap-add NET_ADMIN -- grep '^CapEff' /proc/self/status
mycontainer run --cap-drop all --cap-add CAP_KILL --cap-add sys_chroot -- grep '^CapBnd' /proc/self/status
```

```text
CapEff:	00000000a80415fa
CapBnd:	0000000000040020
```

Capabilities show in what the process can do. Root reads a mode `000` file thanks to `CAP_DAC_OVERRIDE`, and mounting needs `CAP_SYS_ADMIN`, which isn't in the default set:

```sh
mycontainer run --cap-drop DAC_OVERRIDE -- sh -c 'echo secret > /tmp/f; chmod 000 /tmp/f; if cat /tmp/f > /dev/null 2>&1; then echo "root reads it"; else echo "permission denied"; fi'
mycontainer run -- sh -c 'if mount -t tmpfs none /tmp 2>/dev/null; then echo "mount allowed"; else echo "mount denied"; fi'
mycontainer run --cap-add SYS_ADMIN -- sh -c 'if mount -t tmpfs none /tmp 2>/dev/null; then echo "mount allowed"; else echo "mount denied"; fi'
```

```text
permission denied
mount denied
mount allowed
```

Root inside, you outside, through a volume:

```sh
mkdir out
printf 'mine\n' > out/host-file
mycontainer run --volume "$PWD/out:/out" -- sh -c 'id -u; echo hi > /out/from-container; find /out/host-file -user 0 -group 0'
find out/from-container -user "$(id -u)" -group "$(id -g)"
```

```text
0
/out/host-file
out/from-container
```

The stage's last test puts everything together: `--init`, hostname, a layer with a program, a volume, the three limits, `--net loopback` and `--cap-drop ALL` in a single container.

## Edge cases

- **Order.** Reduce capabilities at the end, right before `execve`: mounting, switching roots and bringing `lo` up need `CAP_SYS_ADMIN` and `CAP_NET_ADMIN`. Dropping capabilities from the bounding set requires `CAP_SETPCAP`, which you still have.
- **With `--init`**, reduce capabilities before creating the command so it inherits them; the init needs nothing more.
- `--cap-add ALL --cap-drop SYS_ADMIN` leaves everything but `SYS_ADMIN`; `--cap-drop ALL --cap-add KILL` leaves only `KILL`.
- `CAP_` alone, without a name, is an unknown name.
- A read-only `/proc/sys` can still be read: `cat /proc/sys/kernel/hostname` keeps working.

## How to implement it

1. While parsing options, turn names into numbers with a 41-entry table (the ones in [capabilities(7)](https://man7.org/linux/man-pages/man7/capabilities.7.html "The list and number of every capability")) and keep the masks of additions and drops.
2. Before `pivot_root`, bind-mount the new `/proc`'s `/proc/sys` onto itself and remount it read-only.
3. Right before `execve` (or before forking the command with `--init`):
   - read `cap_last_cap` and compute S;
   - for each capability from 0 to `cap_last_cap` that isn't in S, [prctl](ref:prctl "Changing the bounding set, ambient capabilities and no_new_privs")`(PR_CAPBSET_DROP, n)`;
   - clear the ambient set with `prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL)`;
   - with [capset](ref:capset "Setting the thread's effective, permitted and inheritable capabilities") set effective and permitted to S and inheritable to 0;
   - enable `prctl(PR_SET_NO_NEW_PRIVS, 1)`.

Useful constants: `PR_CAPBSET_DROP` = 24, `PR_SET_NO_NEW_PRIVS` = 38, `PR_CAP_AMBIENT` = 47 with `PR_CAP_AMBIENT_CLEAR_ALL` = 4, and version 3 of the `capset` header = `0x20080522`, which uses two 32-bit words per set (bits 0–31 and 32–63).

- **C**: `prctl` is in `<sys/prctl.h>`; the `capset` structures (`__user_cap_header_struct` and `__user_cap_data_struct`) are in `<linux/capability.h>`; call `syscall(SYS_capset, &header, data)`.
- **Go**: there are no wrappers; use `syscall.RawSyscall6(syscall.SYS_PRCTL, ...)` and `syscall.RawSyscall(syscall.SYS_CAPSET, ...)` with your own structures. Capabilities are **per thread**: do this on the thread pinned with `runtime.LockOSThread()`, the same one that calls `syscall.Exec` or creates the command with `--init`.
- **Rust**: declare `prctl` (variadic) and `syscall` in your `extern "C"` block. `SYS_capset` is 126 on x86_64 and 91 on aarch64; the header is two `u32` and the data six `u32` (effective, permitted and inheritable of the low word, then of the high word).

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --cap-drop ALL --cap-add NET_BIND_SERVICE -- grep -e '^Cap' -e '^NoNewPrivs' /proc/self/status
mycontainer run --init --cap-drop ALL -- grep '^CapEff' /proc/self/status
EOF
sh harness/run.sh < scenario.sh
```

## Debugging

- `CapEff` is `000001ffffffffff`: you didn't touch the bounding set (or, in Go, did it on another thread).
- `CapBnd` is right but `CapEff` is 0: besides reducing the bounding set, you emptied the permitted set before `execve`, and `no_new_privs` prevents getting it back; set permitted and effective to S.
- `PR_CAPBSET_DROP: Invalid argument`: you looped past `cap_last_cap`.
- `pivot_root` or `mount` fail with `EPERM` after this stage: you reduced capabilities too early.
- `/proc/sys` shows as `rw`: the read-only remount of the bind is missing.
- With `--init`, the command keeps every capability: you reduced them after creating it.

## Acceptance criteria

- By default the container keeps 14 capabilities and sets `NoNewPrivs`.
- `--cap-add` and `--cap-drop` adjust the set, including `ALL`.
- Without `CAP_DAC_OVERRIDE`, root can't read a mode `000` file.
- Mounting inside needs `--cap-add SYS_ADMIN`.
- `/proc/sys` is read-only even with every capability.
- Your files are root's inside; root's files are yours outside.
- The command started by `--init` gets the same reduced set.
- Unknown capability names exit with 125.
- All features together in one container.
