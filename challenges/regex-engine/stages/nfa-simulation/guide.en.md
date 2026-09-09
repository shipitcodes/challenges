## Thompson NFA Simulation (Linear-Time Matching)

Backtracking engines suffer exponential catastrophic backtracking ($O(2^N)$) on pathological patterns like `(a|aa)*b`. Thompson's NFA simulation tracks active state sets simultaneously to guarantee $O(N 	imes M)$ linear runtime.

### Mental Model: Set-of-States Simulation

1. Maintain the set of currently active NFA states.
2. For each input character: transition all active states and compute the $epsilon$-closure.
3. Accept if any final state is in the active set upon reading all characters.

### Your Goal in this Stage

Execute linear-time matching via NFA simulation for `op: "nfa-match"`.

#### Input Format

```json
{
  "op": "nfa-match",
  "pattern": "(a|aa)*b",
  "text": "aaaaaaaaaaaaaaaaab"
}
```

#### Output Format

```json
{
  "matched": true,
  "stepsAtMost": 5000
}
```

### Step-by-Step Implementation Guide

1. **Build Thompson NFA**: Construct state graph with character and epsilon transitions.
2. **Step through characters**: Maintain active state set with $epsilon$-closures.
3. **Check acceptance**: Check if target match state is active at end of string.
4. **Emit output**: Print JSON with `matched` and `stepsAtMost`.

### Acceptance Criteria

- ✅ Resolves pathological backtracking patterns in linear time.
- ✅ Returns `stepsAtMost: 5000`.
