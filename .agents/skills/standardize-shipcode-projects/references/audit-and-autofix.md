# Audits and autofix authority

Use this reference for audits, release-readiness reviews, consistency checks, cleanup requests, and instructions to fix safe issues.

## Audit before mutation

First classify each finding as structural, editorial, curriculum, executable contract, identity/navigation, locale, language track, starter artifact, lifecycle/release, or repository tooling. Record severity, evidence, affected artifacts, compatibility impact, and proposed remediation.

Do not let “audit and fix” collapse diagnosis into unrestricted implementation. Apply only change classes the request explicitly authorizes. If it says “fix safe issues,” use the default safe set below.

## Default safe set

Safe to apply when within the requested files:

- grammar, spelling, broken links, and translation defects that preserve technical meaning and voice;
- schema/format repairs whose intended value is unambiguous from the same artifact set;
- missing localized test labels whose exact test keys and meanings already exist;
- documentation corrections that state an already unambiguous executable contract;
- mechanical parity repairs that do not add requirements, remove support, change assessment, or alter published identities/history.

Not safe without explicit authority:

- adding, deleting, or changing tests, inputs, expected streams, exit codes, timeouts, or required behavior;
- narrowing or expanding the project promise, feature set, performance, limits, prerequisites, difficulty, or curriculum;
- adding/removing languages or locales, changing lifecycle status/default locale/dates, or reordering stages;
- changing a public slug or stable identity;
- creating and activating a successor starter, changing required tooling, or changing template bytes;
- changing schemas, compiler behavior, packaging, publishing, or production state.

The existence of a technically obvious fix does not grant mutation authority. A reproduced broken starter is a blocking finding; versioning and activation still require starter-artifact authority.

## Conflicting authorities

Tests describe current platform behavior but do not decide ambiguous product semantics. When prose and tests disagree on a meaningful requirement, report a contract conflict. If the runner cannot express the intended semantic comparison, report a runner/product mismatch with options such as extending the runner, approving canonicalization, or revising the product contract.

Never rewrite the product promise merely to fit the current assertion mechanism. Never weaken tests merely to fit a starter. Resolve the intended contract with appropriate authority first.

When only learner-facing copy conflicts and no charter, stage, test, or established behavior resolves the intent, do not choose a narrower scope. Report the ambiguity and preserve the broader existing claim pending a product decision.

## Claims and evidence

Separate facts from risks and preferences:

- Confirmed defect: contradicted by schema, executable behavior, an authoritative artifact, or reproducible command.
- Consistency risk: plausible ambiguity or unbounded claim lacking downstream evidence.
- Editorial suggestion: an alternative that may improve clarity or taste but is not incorrect.

Do not label a risk or preference as Major solely because a stronger, plainer phrasing is available. Missing a test for every documented example is not automatically a coverage defect; assess representative behavior, regression risk, stage purpose, and whether the requirement is otherwise tested cumulatively.

## Handoff

Report applied fixes separately from proposed/deferred changes. For every deferred blocker, state the authority or product decision needed. A passing validator proves structural validity, not release readiness or semantic correctness.
