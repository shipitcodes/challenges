# Stage guides and test contracts

Use this reference whenever a stage, guide, localized test label, or `tests.json` changes.

## Design the contract first

Define what the learner's program receives and what observers can verify. The shared contract must work for every language in `challenge.json.languages`; avoid requiring a language-specific directory, API, type, or dependency.

Prefer small deterministic cases with one diagnostic purpose each. Cover the primary success path, important boundaries, malformed inputs when relevant, and preservation of previously learned behavior. Avoid network, wall-clock, randomness, host-specific paths, ordering accidents, or huge fixtures unless the skill being taught requires them and the runner controls them.

Tests are representative contracts, not a requirement to enumerate every example or grammar production independently. Before calling an omitted case a defect, check whether it is equivalent to an existing case, exercised cumulatively later, important for regression risk, and promised as a distinct behavior.

## `tests.json` format

```json
{
  "format_version": 1,
  "timeout_ms": 2000,
  "tests": [
    {
      "key": "descriptive-stable-key",
      "name": "short internal description",
      "stdin": "input sent verbatim\n",
      "expect": {
        "stdout_equals": "exact expected output\n",
        "exit_code": 0
      }
    }
  ]
}
```

The schema also supports optional `stderr_contains`. At least one of the output assertions should explain the behavior being tested, although the schema does not enforce that. `timeout_ms` is positive and at most 30,000; use the smallest realistic allowance. Test keys are unique kebab-case identifiers. Inputs and expected streams are byte-sensitive strings: account for final newlines deliberately.

`name` is language-independent internal content. The learner-facing label lives in each locale's `testLabels` under the exact same key. The label set must exactly equal the test key set—no missing, stale, or extra labels.

## Reading stages

A reading stage uses `"tests": []` and `"testLabels": {}` in every locale. State prominently in the guide that no test or submission is required and tell the learner how to mark it complete.

## Change safety

Published test keys are identities; preserve them unless the behavior itself is being replaced. Any input or expectation change affects executable behavior and creates a new platform revision. Call that out before editing if the request sounds merely editorial.

Adding a test also changes assessment and requires revision authority. The current compiler emits revision version `1` without a content-level version field. Until a migration mechanism exists, do not silently modify published tests in place during an audit; propose the change and request the compatibility decision.

An exact `stdout_equals` assertion reveals what the runner currently enforces, but it does not by itself settle ambiguous semantic intent such as map ordering or numeric normalization. When the guide's explicit semantics and the available matcher disagree, report a runner/product mismatch. Do not rewrite the learning goal to accommodate the matcher without a product decision.

Never weaken a test only to accept an incomplete starter or implementation. Resolve the intended contract first, then align guides, labels, tests, and starters.

## Verification

Run `pnpm check` after every coherent contract change. Read failures as structural evidence rather than patching around the compiler. Then inspect the diff for escaped characters, exact whitespace, locale parity, duplicate positions/keys, and accidental solutions in guide snippets.
