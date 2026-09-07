# Change classification and propagation

Use this reference before editing an existing project. Classify by effect, not by diff size.

## Editorial-only

Examples: clarity, grammar, tone, or translation improvements that preserve all requirements and examples.

Review sibling locales and nearby content for terminology. Do not change tests, keys, identities, or starter bytes unless the corrected text exposes a real contradiction; if it does, reclassify the work.

Adding qualifiers such as “subset,” “focused,” or “not every feature”; removing scale, compatibility, or performance claims; or changing prerequisites and learner promises is not editorial-only. Classify it as curriculum/product scope even when the diff changes only prose.

## Curriculum

Examples: prerequisites, learning outcomes, milestone boundaries, stage ordering, optionality, guide substance, or time/difficulty estimates.

Review the full dependency chain, milestone `stageCount`, global stage positions, landing promises, and all locales. If observable acceptance changes, also classify as contract work.

## Executable contract

Examples: stdin format, stdout normalization, stderr rules, exit status, timeout, test input, or expected output.

Treat this as compatibility-sensitive. Update guides, acceptance language, every locale's labels where necessary, and every active starter affected by the boundary. Changing test inputs or expectations creates a platform revision; surface that implication explicitly.

Adding a test also tightens assessment and is a platform revision, even when it covers already documented behavior. If the repository has no implemented revision mechanism for the affected contract, do not edit tests in place during an audit. Report the proposed patch and the missing migration/version decision unless the user explicitly authorizes that compatibility risk.

## Identity or navigation

Examples: challenge/stage slug, folder, stable key, or position.

Never reuse or rename a published stable key. Consider existing attempts and links before changing slugs or order. A folder rename tied to a stable key is an identity change, not cleanup.

## Locale

Examples: adding a locale or changing default locale.

Adding `content/<locale>.json` commits the project to that locale for every milestone and every stage content/guide file. Validate complete parity in the same change. Changing the default locale affects product behavior and requires an explicit decision.

## Language track

Examples: adding/removing a language or changing its supported runtime.

Confirm the technology exists. For a `beta` or `available` project, add an active, validated starter in the same coherent change. Removal affects existing attempts and starter history; do not delete retired versions.

Interpret “support X and Y” as additive unless the user says “only,” “exactly,” “remove,” or equivalent. Naming desired tracks does not authorize removing existing ones, even from a `soon` project. Distinguish declared/planned tracks from runnable tracks with active starters.

## Starter artifact

Any byte change under `template/` requires a new immutable version. Compatibility, requirements, platform, rendering, or template behavior changes normally require a new version too. Retire the previous active manifest only when its successor is ready.

## Lifecycle or release

Examples: `soon` to `beta`, `beta` to `available`, publication date, export, or production publish.

Use the readiness gates in `lifecycle-and-release.md`. A passing validator is necessary but does not establish editorial or product readiness. Publishing is an external mutation and requires explicit user authorization.

## Repository tooling

Examples: schemas, compiler, packaging, validation, export, or publishing code.

Assess migration impact across every project and historical starter, not only the motivating example. Update documentation and skills when the canonical behavior changes. Do not loosen global validation to accommodate one malformed project without a deliberate format decision.
