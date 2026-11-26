# Changelog

Notable repository-tooling and content-contract changes are documented here.
Individual editorial corrections remain visible in Git history.

## Unreleased

### Added

- Open-source community health and contribution documentation.
- Generated JSON Schemas and editor associations.
- Automated tooling tests and native starter smoke checks.
- Safe challenge creation and starter versioning commands.
- always-on-agent opens as `beta`: 13 stages and 114 tests covering the event
  inbox, timers, memory, permissions with deferred approval, and the outbox,
  with Python and TypeScript starters (version 1) whose harness runs a fake
  model and a fake delivery service. See
  [the design and verification record](docs/ALWAYS_ON_AGENT.md).

### Changed

- mcp-server moves from `beta` to `available`, the first Ready project. A
  reference solution on each active starter (Go 1, Python 2, TypeScript 3)
  passes all 18 tests from the rendered template. New starter versions
  python 2 and ts 3 answer each line as it arrives: the previous versions only
  replied at EOF (TypeScript read all of stdin first; Python left `print`
  buffered), so a real MCP client that keeps stdin open never got a reply.
  Both guides now say to flush each response and give the `add` error text.
- Code/tooling is licensed under Apache-2.0 and educational content under
  CC BY-SA 4.0.
- Validation enforces per-milestone stage counts, canonical starter paths,
  manifest identity, version alignment, and complete placeholder rendering.
- Publication packages all starters locally before its first external write and
  applies bounded network timeouts.
- Publication synchronizes starter artifacts only for startable projects, while
  continuing to validate and package the complete local starter history.
- Publication sends the catalog compressed with gzip and signs the compressed
  bytes. The uncompressed catalog (5.9 MiB) no longer fit the production
  route's 4.5 MB request limit. Publication and `pnpm check` fail when the
  compressed catalog exceeds 4 MiB.
- Publication continues past a retired starter version that production never
  received: finalize answers `404 starter_not_found` for a version created and
  retired while its project was `soon`, and there is nothing to retire. Eight
  such versions stopped the 10dc960 release after its catalog was live.
- Stage contracts support explicit revisions, and readiness blockers keep
  incomplete projects out of executable catalog exports.
- Seventeen projects held in preparation open as `beta` with new contract
  revisions that observe real behavior (bittorrent, coding-agent, dns-resolver,
  garbage-collector, git, grep, http-server, json-parser, key-value-db,
  lisp-interpreter, mini-compiler, raytracer, redis, shell, sqlite-reader,
  thread-pool, vector-search-engine). container-runtime is rebuilt but stays
  `soon` until the sandbox capability blocker is verified. See
  [the beta readiness report](docs/BETA_READINESS.md).
- New stages: coding-agent `chat-completions`; grep `quiet-and-silent`,
  `repetition`, `alternation-and-groups`, `binary-files`, `streaming-input`,
  `color-output`; redis `concurrent-clients`, `background-save`;
  vector-search-engine `metadata-filters`, `seeded-levels`, `graph-insertion`,
  `index-maintenance`, `recall-evaluation`.
- New active starter versions for every track of the 18 rebuilt projects; the
  former versions are retired unchanged. Several starters now ship test
  harnesses under `harness/` and declare the tools they need (`sh`, `mktemp`,
  `mkfifo`, `unshare`).
- `test/content-readiness.test.mjs` replaces the grep, DNS, and
  garbage-collector checks with independent oracles for the new contracts.
