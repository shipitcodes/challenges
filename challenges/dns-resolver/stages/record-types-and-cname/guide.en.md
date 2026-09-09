## Record Types and CNAME Chains

A `CNAME` record is an alias pointing to another domain name. Resolvers follow CNAME chains to uncover the terminal canonical name and its corresponding IP addresses.

### Mental Model: Chasing CNAME Aliases

When resolving `"www.example.test"`:

1. `CNAME: www.example.test -> origin.example.test`
2. `A: origin.example.test -> 192.0.2.10`
   The canonical name is `origin.example.test`, resolving to `["192.0.2.10"]`.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "resolve-chain"`, query `name`, and `answers`. Output `canonical` name and resolved `addresses`.

#### Input Format

```json
{
  "op": "resolve-chain",
  "name": "www.example.test",
  "answers": [
    {
      "type": "CNAME",
      "name": "www.example.test",
      "target": "origin.example.test"
    },
    { "type": "A", "name": "origin.example.test", "address": "192.0.2.10" }
  ]
}
```

#### Output Format

```json
{
  "canonical": "origin.example.test",
  "addresses": ["192.0.2.10"]
}
```

### Step-by-Step Implementation Guide

1. **Follow alias chain**: Follow CNAME targets until reaching a non-CNAME name (`canonical`).
2. **Collect IPs**: Find all `A` records matching `canonical` and collect `address` values.
3. **Emit output**: Print JSON object to stdout.

### Acceptance Criteria

- ✅ Resolves single and multi-hop CNAME chains.
- ✅ Collects all matching IP addresses under canonical name.
