# Immutable starter versioning

Use this reference whenever starter bytes, metadata, or activation may change.

## Classify the change

A new version is required for any change under `template/`, including wording, whitespace, dependency versions, config, comments, or formatting. It is also the safe default for a manifest change that alters compatibility, rendering, requirements, or delivered behavior.

Do not create a new version merely to retire an active starter as part of activating its successor. That controlled `status: active` to `status: retired` change is the expected transition on the old manifest; its template remains untouched.

If a historical manifest is factually wrong but no replacement is being activated, stop and surface the compatibility implications rather than rewriting history silently.

## Upgrade sequence

1. Inspect all numeric version directories and choose `max + 1`; never fill or reuse a historical gap.
2. Copy the latest appropriate version into the new directory without modifying the source version.
3. Set the new manifest's `version` to the new directory number and `status` to `active`.
4. Apply requested changes only in the new version.
5. Change the previously active manifest to `retired`. Do not alter its template or other fields.
6. Run native checks for the new template and then `pnpm check`.
7. Inspect `git diff --stat` and the full diff. The old version should show only its intentional status transition; the new directory contains the replacement artifact.

Keep retired versions forever because existing attempts may depend on their exact bytes. Do not rename version directories or starter slugs to make the tree look cleaner.

## Activation rules

There may be at most one active manifest for each `<challengeSlug>/<trackSlug>`. For `beta` and `available` challenges, every declared language must have exactly one active starter. For `soon`, starters may exist but do not make the challenge startable by themselves.

When adding a language to a startable challenge, create and validate its active starter in the same coherent change as the language declaration, or keep the project non-startable until all tracks are ready.
