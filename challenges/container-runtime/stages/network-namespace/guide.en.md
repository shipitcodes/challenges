## Container Networking: Veth Pairs and Routing

To connect a container, runtimes create a virtual Ethernet pair (_veth pair_) acting as a virtual wire: one end resides on the host and the peer end moves into the container's network namespace.

### Mental Model: Network Setup Steps

For container `c1` with host IP `10.0.0.1/24` and guest IP `10.0.0.2/24`:

1. `"veth:c1-host:c1-guest"`: Create veth pair.
2. `"move:c1-guest"`: Transfer guest end into container namespace.
3. `"up:lo"`: Bring up loopback interface.
4. `"addr:10.0.0.2/24"`: Assign container IP.
5. `"route:default:10.0.0.1"`: Route default gateway through host IP (stripping CIDR prefix).

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "network-plan"`, `id`, `hostCidr`, and `guestCidr`. Output the execution `steps`.

#### Input Format

```json
{
  "op": "network-plan",
  "id": "c1",
  "hostCidr": "10.0.0.1/24",
  "guestCidr": "10.0.0.2/24"
}
```

#### Output Format

```json
{
  "steps": [
    "veth:c1-host:c1-guest",
    "move:c1-guest",
    "up:lo",
    "addr:10.0.0.2/24",
    "route:default:10.0.0.1"
  ]
}
```

### Step-by-Step Implementation Guide

1. **Extract gateway**: Strip mask from `hostCidr` (take IP preceding `/`).
2. **Build steps**:
   - `"veth:${id}-host:${id}-guest"`
   - `"move:${id}-guest"`
   - `"up:lo"`
   - `"addr:${guestCidr}"`
   - `"route:default:${gateway}"`
3. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Names veth endpoints following container ID.
- ✅ Computes gateway IP from host CIDR.
