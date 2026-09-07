## Sweep

Free unmarked objects and clear marks on survivors. Preserve earlier capabilities and use the fixture only to make observation deterministic.

### Contract

The harness models the heap with JSON objects, integer addresses, and explicit references. Output sorts objects by address for deterministic results.

```json
{
  "op": "sweep",
  "objects": [
    [0, true, 16],
    [16, false, 8],
    [24, true, 8]
  ]
}
```

produces exactly:

```json
{ "live": [0, 24], "free": [[16, 8]] }
```

Emit compact JSON with a final newline. Invalid input leaves stdout empty, writes `error` to stderr, and exits non-zero.

### Design and limits

Separate policy, mutable state, and system effects. Make resource ownership, cleanup order, and pre/post-operation invariants explicit. Do not replace the central mechanism with a simulation: the fixture controls inputs and time while your code implements isolation, memory, or synchronisation as appropriate.

Test empty boundaries, mid-operation failures, and idempotent cleanup. Sort output only at the presentation boundary.

### Acceptance

- The example produces the exact output.
- Resources are not leaked and work is not duplicated.
- Failure leaves the system coherent.
