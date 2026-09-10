# Releasing content

Merging to `main` does not publish. Production release is a separate manual
operation protected by the `production-content` GitHub environment.

## Readiness

1. Confirm CI passed tests, catalog validation, generated-schema validation,
   formatting, and every starter runtime matrix job.
2. Review contract revisions, stable identities, locale/track parity, and
   retired starter history.
3. Confirm every `beta` project is complete and every `available` project has
   resolved editorial and portability review.
4. Record noteworthy contract/tooling changes in `CHANGELOG.md`.

## Publication protocol

The client compiles the catalog and packages every starter before making any
external request. Each archive has deterministic bytes, a SHA-256 digest, and a
size limit. The production API prepares missing uploads, rejects overwrite, and
finalizes starter metadata.

The service endpoints must make `prepare` and `finalize` idempotent and retain a
release revision so rerunning the same commit is safe. The protected environment
must require maintainer approval. Never print, copy, or request the HMAC secret.

Trigger the `Publish content` workflow for one reviewed commit. Do not run the
local publication command against production. If a request fails after the
catalog response, rerun only after checking the release revision in production;
do not change artifact bytes under the same starter version.

## Recovery

- Schema/digest rejection: correct the source through a new pull request.
- Starter upload interruption: verify the recorded digest, then rerun the same
  revision; uploads are create-only and finalization must be idempotent.
- Wrong content contract: create an explicit platform revision. Never rewrite a
  published test or retired starter in place.
