Until now the container shares the host's network: it sees its interfaces and can talk to any service listening on the host's `127.0.0.1`. In this stage you give it its own network namespace and decide, with `--net`, which network it gets.

## Mental model

A [network namespace](https://man7.org/linux/man-pages/man7/network_namespaces.7.html "An isolated copy of the network stack: interfaces, addresses, routes, sockets and /proc/net") is a complete, separate network stack: interfaces, addresses, routing tables, sockets, firewall rules and the contents of `/proc/net`. A new one comes with a single interface, `lo`, **down**: without it, not even `127.0.0.1` works inside.

Connecting a container to the outside takes a `veth` pair and a bridge in the host's namespace, and creating them requires network privileges on the host. Rootless runtimes (Podman, rootless Docker) solve it with a user-space network stack (slirp4netns or pasta). That's beyond this challenge: here you implement the three modes that need no privileges outside the container.

```mermaid
---
title: --net modes
---
flowchart LR
  none["--net none (default): new namespace, lo down"]
  loopback["--net loopback: new namespace, lo up with 127.0.0.1"]
  host["--net host: no new namespace, the host's network"]
```

Bringing `lo` up means setting the `IFF_UP` flag on the interface. When you do, the kernel assigns it `127.0.0.1/8` and creates its local routes, which show up in `/proc/net/fib_trie`. The shortest way is the `SIOCSIFFLAGS` `ioctl` described in [netdevice(7)](https://man7.org/linux/man-pages/man7/netdevice.7.html "Reading and changing an interface's flags with SIOCGIFFLAGS and SIOCSIFFLAGS"); netlink works too.

## Contract

Everything before still holds. New: `--net MODE`.

- `none` (default): the container has a new network namespace with only `lo`, down and without addresses.
- `loopback`: new namespace with `lo` up, so `127.0.0.1` is a local address of the container.
- `host`: no network namespace is created; the container sees exactly the host's interfaces.
- Any other value, or `--net` without a value, exits with 125 and `error:`.

`lo` is brought up from inside the container, before dropping privileges: the process is root in the user namespace that owns the new network namespace, so it has `CAP_NET_ADMIN` over it.

## Examples

`/proc/net/dev` lists the interfaces of the reader's namespace; its first two lines are headers:

```sh
mycontainer run -- cat /proc/net/dev > dev.txt
tail -n +3 dev.txt | cut -d: -f1 | tr -d ' '
```

```text
lo
```

```sh
mycontainer run -- sh -c 'if grep -q "127.0.0.1" /proc/net/fib_trie; then echo "127.0.0.1 configured"; else echo "no 127.0.0.1"; fi'
mycontainer run --net loopback -- sh -c 'if grep -q "127.0.0.1" /proc/net/fib_trie; then echo "127.0.0.1 configured"; else echo "no 127.0.0.1"; fi'
```

```text
no 127.0.0.1
127.0.0.1 configured
```

The namespace's identity is compared with the host's, as in the first stage:

```sh
host=$(ls -l /proc/self/ns/net | cut -d'>' -f2)
for mode in none loopback host; do
  mycontainer run --net "$mode" -- ls -l /proc/self/ns/net > raw
  if [ "$(cut -d'>' -f2 raw)" = "$host" ]; then echo "$mode: shared with host"; else echo "$mode: new"; fi
done
```

```text
none: new
loopback: new
host: shared with host
```

## Edge cases

- With `--net host` the container doesn't get `CAP_NET_ADMIN` over the host's network: that network belongs to the initial user namespace, not to the container's. Seeing isn't the same as being able to change.
- `lo` must be brought up in the container's namespace, not the parent's: do it in the child.
- Without `CLONE_NEWNET` in the `clone`, `--net none` and `--net loopback` would be the same as `host`: check it with the identity test.
- `none` creates no interfaces and doesn't touch `lo`: it leaves the namespace as the kernel created it.

## How to implement it

1. Validate `--net` while parsing options.
2. Add `CLONE_NEWNET` to the `clone` flags except for `host`.
3. In the child, with `loopback`: open an `AF_INET`/`SOCK_DGRAM` socket, read the flags of `"lo"` with `SIOCGIFFLAGS`, add `IFF_UP` and [write them](ref:interface-flags "Changing an interface's flags with ioctl") with `SIOCSIFFLAGS`. The `ifreq` structure starts with the interface name in 16 bytes, followed by a 24-byte union whose first 2 bytes are the flags.

- **C**: `struct ifreq` and the constants come from `<net/if.h>` and `<sys/ioctl.h>`.
- **Go**: `syscall.Socket` and `syscall.Syscall(syscall.SYS_IOCTL, ...)` with your own 40-byte structure (`[16]byte` for the name, `uint16` for the flags and padding); `syscall.SIOCGIFFLAGS`, `syscall.SIOCSIFFLAGS` and `syscall.IFF_UP` already exist.
- **Rust**: declare `socket` and `ioctl` in your `extern "C"` block; a `[u8; 40]` works as `ifreq`, with the flags at offset 16 (little-endian on x86_64 and aarch64). `SIOCGIFFLAGS` is `0x8913` and `SIOCSIFFLAGS` is `0x8914`.

## Testing locally

```sh
cat > scenario.sh <<'EOF'
mycontainer run --net loopback -- sh -c 'cat /proc/net/dev; grep -c 127.0.0.1 /proc/net/fib_trie'
mycontainer run --net host -- cat /proc/net/dev
EOF
sh harness/run.sh < scenario.sh
```

## Debugging

- `eth0` or other interfaces show up without `--net host`: `CLONE_NEWNET` is missing.
- `SIOCSIFFLAGS: Operation not permitted`: you tried it in the parent (the host's namespace) or after dropping capabilities.
- `no 127.0.0.1` with `--net loopback`: you read the flags of another interface (name copied wrong into `ifreq`) or didn't write them back.
- `host: new`: you create the network namespace even when the mode is `host`.

## Acceptance criteria

- The container only has the `lo` interface.
- By default (`--net none`), `lo` stays down without `127.0.0.1`.
- `--net loopback` brings `lo` up with `127.0.0.1`.
- `none` and `loopback` create a network namespace; `host` shares the host's.
- `--net host` shows exactly the host's interfaces.
- An unknown `--net` mode exits with 125.
