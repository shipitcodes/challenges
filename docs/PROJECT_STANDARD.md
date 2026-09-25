# Project product standard

A Shipcode project teaches one durable technical mechanism by building a
recognizable, locally testable artifact. Its landing promise, milestones,
stages, tests, translations, and starters describe one shared behavior.

## Project charter

Before authoring, define the target learner, assumed skills, final observable
program, input/output/error conventions, core mechanisms, non-goals, resource
limits, milestone progression, estimated effort, and supported language tracks.

Tests must be deterministic and language-neutral. Prefer stdin, stdout, stderr,
exit status, and runner-controlled files. Specify exact ordering, whitespace,
encoding, normalization, errors, and limits wherever assessment depends on them.

## Traceability

Every important promise must follow this chain:

```text
project outcome
→ milestone capability
→ stage objective and guide
→ localized labels and tests
→ equivalent starter boundary for every language
→ compiled catalog and packaged artifact
```

Missing links represent an unfulfilled promise, an unstated test requirement,
or an unequal starting point. Review structure, semantics, behavior, pedagogy,
locales, tracks, and historical compatibility—not only schema validity.

## Severity

- Blocking: invalid or missing artifacts, broken commands, contradictory
  executable behavior, solution leakage outside `solutions/`, or destructive
  history changes.
- Major: unstated tested behavior, unmet promises, unequal locales/tracks,
  incorrect prerequisites, or curriculum dependency gaps.
- Minor: terminology, clarity, metadata, and maintainability issues without
  behavioral impact.
