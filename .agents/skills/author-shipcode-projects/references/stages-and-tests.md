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

## Explained references in guides

Use Markdown's optional link title when a technical term benefits from a concise
explanation and a reference to official documentation:

```markdown
[fork](https://man7.org/linux/man-pages/man2/fork.2.html "Creates a child process")
```

Shipcode renders the visible label as an interactive term. Hovering or focusing
it reveals the quoted title as a tooltip and includes the URL as a “View official
documentation” link. Write the summary in the same locale as the guide and make
it useful even when the learner does not open the documentation.

Prefer primary, official documentation. Use an ordinary Markdown link without a
title only when a summary adds no value:

```markdown
[fork(2) manual](https://man7.org/linux/man-pages/man2/fork.2.html)
```

Only `http`, `https`, and root-relative URLs render as links. Do not use this
syntax for general asides or hide required instructions inside a tooltip.

## Figures

Use a figure when a structure is easier to see than to paraphrase. Keep it
readable on the dark guide background.

```markdown
![Derivation tree](assets/derivation.svg "The parser groups tokens into a tree")
```

```chart
type: line
title: Training loss
unit: error
epoch 1: 0.82
epoch 2: 0.41
epoch 3: 0.19
```

```mermaid
---
title: From bytes to a value
---
flowchart LR
  bytes[Bytes] --> lexer[Lexer]
```

Put shared image files in `stages/<stable-key>/assets/` and cite
`assets/<kebab-name>.svg`. Alt text is required in each locale. The optional
Markdown title is the caption. Remote images must be `https`. A chart is `bar`
or `line`; a line needs two points. Give every diagram a `title` or `accTitle`.
Do not hide a required step only inside a figure. These files are not part of
the test contract.

## Change safety

Published test keys are identities; preserve them unless the behavior itself is being replaced. Any input or expectation change affects executable behavior and creates a new platform revision. Call that out before editing if the request sounds merely editorial.

Adding a test also changes assessment and requires revision authority. With
authorized contract work, run `pnpm version:stage <challenge> <stage>` before
editing. It archives the current contract under `revisions/<version>.json` and
increments `stage.json.revisionVersion` (default 1). The compiler exports that
version and requires all preceding archives. Archives are immutable. During an
audit without correction authority, report the compatibility decision instead.

An exact `stdout_equals` assertion reveals what the runner currently enforces, but it does not by itself settle ambiguous semantic intent such as map ordering or numeric normalization. When the guide's explicit semantics and the available matcher disagree, report a runner/product mismatch. Do not rewrite the learning goal to accommodate the matcher without a product decision.

Never weaken a test only to accept an incomplete starter or implementation. Resolve the intended contract first, then align guides, labels, tests, and starters.

## Verification

Run `pnpm check` after every coherent contract change. Read failures as structural evidence rather than patching around the compiler. Then inspect the diff for escaped characters, exact whitespace, locale parity, duplicate positions/keys, and accidental solutions in guide snippets. A base solution belongs only under `solutions/<track>/<stage-stable-key>/`.
