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

## Promoting a project to `available`

`beta` means the complete project is open for learner feedback. `available`
means Shipcode is ready to promote it as a stable, broadly usable project. A
project may move from `beta` to `available` only when all of these checks pass:

- Every published stage has a usable guide in every locale declared by the
  project.
- Tests and every active starter have been exercised end to end, from project
  initialization through a passing final submission.
- Catalog copy, difficulty, effort estimate, tags, terminology, examples,
  portability, and error-path coverage have been reviewed.
- Locale and language tracks expose equivalent behavior, and there are no
  unresolved blocking or major findings.
- Product has explicitly approved the project for promotion as Ready.
- The project has `"status": "available"` in `challenge.json`; after publishing,
  `/projects` has been smoke-tested to confirm production shows the same status.

Projects that do not pass every check remain `beta`. They may be visible in the
catalog with a Beta badge, but must not be used as the primary Ready call to
action or included in Ready counts.

The current canonical flagship is `neural-network`. Keep the website hero and
Ready statistics aligned with its published catalog status. Changing the
flagship is a product decision and must include the corresponding repository,
publication, and website changes in one coordinated release.

## Publication protocol

The client compiles the catalog, the reference solutions, and every starter
before making any external request. It publishes the catalog first, then one
signed request per reference stage (`upsert`) and one request per track
(`retain`) that deletes active-version rows whose stage slug is absent. A
project with no `solutions/` directory is omitted, so an existing reference is
kept. A project that has the directory publishes every declared language; a
missing track folder clears that track.

The catalog request body is the JSON document compressed with gzip and sent
with `content-encoding: gzip`. Its HMAC signature covers the compressed bytes
exactly as sent, so the route verifies the signature before decompressing.
The production route runs as a Vercel function that rejects bodies over 4.5 MB
(`413 FUNCTION_PAYLOAD_TOO_LARGE`). The client refuses a compressed catalog
over 4 MiB, and `pnpm check` reports the compressed size so CI fails before a
release could. Deploy gzip support in `POST /api/internal/content/releases`
before publishing a revision that sends the compressed catalog.

Deploy the Shipcode route `POST /api/internal/content/solutions` before the
first `solutions/` tree is published. A repository with no reference solutions
does not call that route. If a later solutions request fails, the catalog can
already be live; rerun the same revision after the route is available. Stale
reference rows remain until a later `retain` succeeds.

Starter artifacts are published only for `beta` and `available` projects
because `soon` projects cannot be initialized. Each archive has deterministic
bytes, a SHA-256 digest, and a size limit. The production API prepares missing
uploads, rejects overwrite, and finalizes starter metadata.

The service endpoints must make `prepare` and `finalize` idempotent and retain a
release revision so rerunning the same commit is safe. The protected environment
must require maintainer approval. Never print, copy, or request the HMAC secret.

Trigger the `Publish content` workflow for one reviewed commit. Do not run the
local publication command against production. If a request fails after the
catalog response, rerun only after checking the release revision in production;
do not change artifact bytes under the same starter version.

## Recovery

- Schema/digest rejection: correct the source through a new pull request.
- Catalog over the request limit: nothing was published, because the catalog
  is the first request. Reduce the catalog or change the publication contract
  through a new pull request before rerunning.
- Starter upload interruption: verify the recorded digest, then rerun the same
  revision; uploads are create-only and finalization must be idempotent.
- Retired starter never published: a version created and retired while its
  project was `soon` has no production record. Its finalize answers
  `404 starter_not_found`; publication logs it and continues. Any other starter
  rejection still stops the run.
- Wrong content contract: create an explicit platform revision. Never rewrite a
  published test or retired starter in place.
