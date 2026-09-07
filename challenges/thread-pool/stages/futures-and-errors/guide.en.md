## Results and errors

Deliver future results and propagate errors or panics to the correct consumer. Preserve earlier capabilities and use the fixture only to make observation deterministic.

### Contract

The harness receives pure tasks with simulated duration and result. The implementation must use real threads, while output is sorted by ID to remove scheduler variation.

```json
{
  "op": "join",
  "outcomes": [
    [0, "ok", 4],
    [1, "error", "boom"]
  ]
}
```

produces exactly:

```json
{ "results": [[0, 4]], "errors": [[1, "boom"]] }
```

Emit compact JSON with a final newline. Invalid input leaves stdout empty, writes `error` to stderr, and exits non-zero.

### Design and limits

Separate policy, mutable state, and system effects. Make resource ownership, cleanup order, and pre/post-operation invariants explicit. Do not replace the central mechanism with a simulation: the fixture controls inputs and time while your code implements isolation, memory, or synchronisation as appropriate.

Test empty boundaries, mid-operation failures, and idempotent cleanup. Sort output only at the presentation boundary.

### Acceptance

- The example produces the exact output.
- Resources are not leaked and work is not duplicated.
- Failure leaves the system coherent.
