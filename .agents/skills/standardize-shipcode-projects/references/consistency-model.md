# Cross-artifact consistency model

Use this reference for reviews, audits, broad edits, or any change touching multiple artifact types.

## Traceability chain

Every important promise should trace through the repository:

```text
project outcome
→ milestone capability
→ stage objective and guide
→ stage test contract and localized labels
→ starter I/O boundary for every language
→ compiled catalog and packaged artifact
```

Missing links indicate one of three defects: an unfulfilled promise, an unstated test requirement, or scaffolding that starts learners from a different contract.

## Consistency dimensions

### Structural

Folder names, slugs, stable keys, positions, milestone references, stage counts, locales, language declarations, starter tracks, versions, and active states satisfy schemas and repository invariants.

### Semantic

Title, summary, overview, learning outcomes, milestone descriptions, stage summaries, guides, test names, and starter README files describe the same artifact and terminology. Claims become more specific downstream; they do not change meaning.

### Behavioral

Guide examples, acceptance criteria, `tests.json`, `shipcode.yml`, entry points, stdout/stderr conventions, exit codes, timeouts, and error behavior agree byte for byte where exactness matters.

### Pedagogical

Prerequisites support the first stage, each stage supports the next, difficulty matches assumed independence, and estimated time reflects the whole path. Tests diagnose the current concept rather than unrelated setup.

### Locale

Every locale has complete coverage and equivalent requirements, limitations, examples, test labels, and calls to action. Natural phrasing may differ; behavioral meaning may not.

### Track

Every language starts with equivalent functionality, missing functionality, commands, and requirements. Idiomatic structure may differ. No starter contains privileged solution logic, undocumented dependency, or a contract unique to its language.

### Historical

Permanent identities remain stable, executable-contract changes are treated as revisions, retired starter artifacts remain unchanged, and lifecycle/status changes do not erase compatibility context.

## Status-aware audit depth

- `soon`: audit metadata, landing content, milestone plan, locale parity, feasibility, and declared language intent. Missing stages, tests, or starters are deferred traceability—not defects—unless the request or copy claims the project is runnable.
- `beta`: audit the full traceability chain and all active starters; incomplete or contradictory learner paths are blockers or major findings.
- `available`: apply the full audit plus stability, polish, portability, regression coverage, and historical-compatibility review.

## Audit procedure

1. Read the project metadata and all landing locales.
2. Map milestones and stages by stable key and position.
3. For each stage, compare every locale's summary and guide against its test keys and exact expectations.
4. Compare the cumulative final-stage contract with the landing-page promise.
5. For each declared language, find the sole active starter and compare its README, run command, prerequisites, and entry point with the contract.
6. Review lifecycle readiness and historical versions.
7. Run `pnpm check` and eligible formatting checks.
8. Report findings by severity and artifact, separating schema failures from editorial judgment.

Skip nonexistent downstream layers allowed by the current status and mark the audit as partial. Do not infer future curriculum details from landing copy alone.

Exact assertions are evidence of current enforced output, but an explicit semantic statement in a guide may reveal a runner limitation instead of a product requirement. Escalate that conflict rather than automatically rewriting either side.

When fixing findings, change the smallest authoritative upstream artifact and propagate only necessary consequences. Do not normalize distinctive prose merely for superficial sameness.

## Severity

- Blocking: invalid schema, missing required artifact, multiple/no active starter for a startable track, solution leakage outside `solutions/`, forbidden file, broken command, contradictory executable behavior, or destructive identity/history change.
- Major: unstated tested behavior, unmet project promise, materially unequal locale/track, incorrect prerequisites/difficulty, or a curriculum dependency gap.
- Minor: terminology drift, unclear example, weak label, small metadata inconsistency, or maintainability issue without behavioral impact.
