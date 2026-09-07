---
name: manage-shipcode-starters
description: Create, revise, validate, or version Shipcode starter manifests and template source trees under starters/. Use when adding language tracks, changing scaffold files, placeholders, runtime requirements, or starter activation; do not use for challenge curriculum and editorial content alone.
---

# Manage Shipcode Starters

Produce a minimal, runnable scaffold that exposes the challenge's I/O contract without implementing its solution. Treat every starter version as an immutable artifact once committed or published.

For new projects, language-track decisions, contract changes, lifecycle changes, or consistency audits, load `standardize-shipcode-projects` first. This skill owns starter-specific implementation and version safety.

## Before editing

1. Read `README.md`, `CONTRIBUTING.md`, the target `challenge.json`, and all existing starter versions for the relevant challenge and track.
2. Read [references/manifest-and-layout.md](references/manifest-and-layout.md) for every starter task.
3. Read [references/template-design.md](references/template-design.md) when creating or changing template files.
4. Read [references/versioning-workflow.md](references/versioning-workflow.md) before changing an existing track or activation state.

## Workflow

1. Confirm the track is declared in `challenge.json.languages`; `custom` is the only exception allowed by the validator.
2. Identify whether the requested change affects artifact bytes. If yes, create the next positive integer version directory by copying the latest relevant version, retire the former active manifest, and edit only the new version.
3. Keep the scaffold language-idiomatic and deliberately incomplete. It may parse process I/O and report errors, but must not contain the algorithm learners are meant to build.
4. Make the run command in `shipcode.yml` work from the generated project root. Declare every required executable in `starter.json`.
5. Declare only supported placeholders and list every file containing placeholders in `renderPaths`.
6. Test the scaffold's native smoke/type/build command when one exists, without adding dependencies to this repository. Then run `pnpm check`.
7. Review old versions to ensure their manifests and templates remain byte-for-byte untouched except for the intentional active-to-retired manifest transition.

## Non-negotiable invariants

- Never edit a retired template. Never replace a published version in place.
- Exactly one version is active per startable challenge/track. Every language of a `beta` or `available` challenge needs an active starter.
- Do not run repository-wide formatting over `starters/**/template/`; byte changes alter the artifact.
- Do not include dependencies, build output, credentials, solutions, symlinks, `.shipcode/context.json`, or machine-specific state.
- Keep templates within 200 files, 1 MiB per file, and 10 MiB total; the packaged archive must also remain within 10 MiB.
- A version directory, `starter.json.version`, and activation plan must agree.

During an audit, a reproduced starter defect does not itself authorize creating and activating a successor. Report it as blocking and apply the versioned fix only when starter-artifact changes are within the user's requested scope.

If the challenge contract itself is unclear or changing, use `author-shipcode-projects` to settle it before adapting starters.
