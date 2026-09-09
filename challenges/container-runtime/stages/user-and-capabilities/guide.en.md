## Security: User Namespaces and Linux Capabilities

To protect the host system, containers restrict privilege boundaries:

1. **User Namespaces**: Map an unprivileged host user (e.g. UID 1000) to container root (UID 0).
2. **Linux Capabilities**: Drop all ambient kernel capabilities except an explicit allowlist (`keep`).

### Mental Model: UID Mapping and Capability Policy

- **uidMap**: Linux syntax `"<insideUid> <outsideUid> <count>"` (e.g. `"0 1000 1"`).
- **drop**: Set to `"all-except"` to enforce default-deny capability posture.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "security-plan"`, `outsideUid`, `insideUid`, and allowlisted `keep` capabilities. Return the security configuration.

#### Input Format

```json
{
  "op": "security-plan",
  "outsideUid": 1000,
  "insideUid": 0,
  "keep": ["CAP_NET_BIND_SERVICE"]
}
```

#### Output Format

```json
{
  "uidMap": "0 1000 1",
  "drop": "all-except",
  "keep": ["CAP_NET_BIND_SERVICE"]
}
```

### Step-by-Step Implementation Guide

1. **Construct uidMap**: `"${insideUid} ${outsideUid} 1"`.
2. **Set policy**: `drop = "all-except"`.
3. **Attach keep list**: Pass through `keep` array.
4. **Emit output**: Print JSON object.

### Acceptance Criteria

- ✅ Formats `uidMap` string accurately.
- ✅ Sets strict capability dropping policy.
