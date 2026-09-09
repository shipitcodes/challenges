## Iterative Resolution and Next-Hop Selection

An iterative resolver chases DNS delegations. When an intermediate server does not possess the answer, it returns NS records in `authority` and glue A records in `additional`.

### Mental Model: Linking Authority NS to Additional Glue

When evaluating a referral response:

1. Find the `NS` record in `authority` and read its `target` hostname.
2. Find the matching `A` glue record in `additional` where `name === target`.
3. Extract its IP `address` as the next-hop `server` to query.

### Your Goal in this Stage

Read a JSON object from **stdin** with `op: "next-hop"`, `query`, `authority`, and `additional`. Determine the next hop target server IP.

#### Input Format

```json
{
  "op": "next-hop",
  "query": "www.example.com",
  "authority": [
    { "type": "NS", "name": "example.com", "target": "a.iana-servers.net" }
  ],
  "additional": [
    { "type": "A", "name": "a.iana-servers.net", "address": "199.43.135.53" }
  ]
}
```

#### Output Format

```json
{
  "server": "199.43.135.53",
  "query": "www.example.com"
}
```

### Step-by-Step Implementation Guide

1. **Find NS target**: Select first `NS` record in `authority`.
2. **Match glue**: Find `A` record in `additional` matching `target`.
3. **Emit output**: Output `server` and `query` in JSON.

### Acceptance Criteria

- ✅ Resolves glue record for authority NS.
- ✅ Preserves query string.
