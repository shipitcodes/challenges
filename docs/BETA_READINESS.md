# Beta readiness of the projects held in preparation

Date: 2026-11-12. Follows [the mitigation status](CONTENT_READINESS_MITIGATION.md)
and [the initial audit](CONTENT_READINESS_AUDIT.md).

The 18 projects that were held as `soon` were rebuilt around their real
artifact. **17 now open as `beta`; `container-runtime` stays `soon`** with one
blocker that only a cloud run can close. The catalog has 21 `beta` projects and
207 startable stages (26 before this change). Nothing here has been published.

## How the rebuilt projects are assessed

The test format only offers stdin, stdout, stderr, and exit status, and
`shipcode test` runs every case in the cloud sandbox, re-running all completed
earlier stages. Each project therefore uses one of four patterns, so tests
observe real behavior instead of acknowledgements:

| Pattern                                                                                                                                           | Projects                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Native stdin: the input is the artifact's own language (source, script, scene, job list).                                                      | garbage-collector, json-parser, lisp-interpreter, mini-compiler, raytracer, thread-pool, vector-search-engine, shell (in a temp workspace) |
| B. Workspace scenario: stdin is a POSIX `sh` script run by `harness/run.sh` in an empty temporary directory, with the learner's CLI on `PATH`.    | git, grep, key-value-db, sqlite-reader, container-runtime, coding-agent, bittorrent                                                        |
| C. Network scenario: the harness starts the learner's real server on a free loopback port and drives an independent client in the track language. | http-server, redis                                                                                                                         |
| D. Scripted peers: protocol-agnostic fake servers in the track language replay scenario bytes.                                                    | dns-resolver (UDP), bittorrent (HTTP tracker and TCP peers), coding-agent (Chat Completions)                                               |

Harnesses are test infrastructure shipped in each starter. They behave
identically across tracks, contain no solution logic, and READMEs ask learners
not to modify them. No rebuilt project depends on `stdout_compare: "json"`:
every assessed output is a fully specified text format compared byte for byte.

## Per-project result

| Project              | Status | Stages (before) | Tests | Hours   | Difficulty              | Active starters              |
| -------------------- | ------ | --------------- | ----: | ------- | ----------------------- | ---------------------------- |
| bittorrent           | beta   | 12              |   103 | 20 → 24 | advanced                | go/2, java/2, python/2       |
| coding-agent         | beta   | 8 (7)           |    58 | 6 → 9   | beginner                | python/3, ts/4               |
| container-runtime    | soon   | 8               |    74 | 16 → 28 | expert                  | c/2, go/2, rust/2            |
| dns-resolver         | beta   | 8               |   118 | 9 → 15  | intermediate            | go/2, python/2, rust/2       |
| garbage-collector    | beta   | 9               |   102 | 18 → 24 | expert                  | c/2, cpp/2, rust/2           |
| git                  | beta   | 12              |   114 | 18 → 22 | advanced                | go/2, python/2, rust/2       |
| grep                 | beta   | 13 (7)          |   156 | 6 → 20  | beginner → intermediate | go/2, python/2, zig/2        |
| http-server          | beta   | 10              |   110 | 12 → 16 | intermediate            | c/2, go/2, python/2, rust/2  |
| json-parser          | beta   | 7               |    90 | 6 → 8   | beginner                | go/2, java/2, python/2, ts/5 |
| key-value-db         | beta   | 14              |   135 | 22 → 30 | advanced                | go/2, rust/2                 |
| lisp-interpreter     | beta   | 11              |   153 | 16 → 20 | advanced                | js/3, python/2, ts/3         |
| mini-compiler        | beta   | 16              |   184 | 30      | expert                  | cpp/2, rust/2, ts/3          |
| raytracer            | beta   | 9               |   110 | 10 → 14 | intermediate            | cpp/2, rust/2, ts/3          |
| redis                | beta   | 12 (10)         |   127 | 14 → 20 | intermediate            | go/2, python/2, rust/2       |
| shell                | beta   | 12              |   132 | 14 → 20 | intermediate            | c/2, go/2, rust/2, zig/2     |
| sqlite-reader        | beta   | 10              |   107 | 15 → 20 | advanced                | go/2, java/2, python/2       |
| thread-pool          | beta   | 8               |    92 | 12 → 14 | advanced                | cpp/2, go/2, rust/2          |
| vector-search-engine | beta   | 10 (5)          |   110 | 18 → 22 | advanced                | go/2, python/2, ts/3         |

Every readiness blocker except container-runtime's was closed with the evidence
its exit criteria asked for. All existing stage stable keys and slugs were kept.
Every changed contract was archived with `pnpm version:stage`; new stages start
at revision 1. Every former active starter was retired with only its `status`
changed. Each stage has guides in both locales with matching acceptance criteria
and test labels.

## Verification

For every project, the authoring pass wrote at least one complete reference
implementation (usually two or three tracks, written independently) and
generated every expected output from it, cross-checked against an independent
oracle where one exists: real git 2.43, Python `sqlite3`, GNU grep 3.11, Redis
7.2.5, dnspython and `dig`, bash/dash/busybox, Python `hashlib`/`zlib`, and
closed-form recomputation. Mutation runs confirmed that deliberately broken
implementations fail in the stage that teaches the concept.

After integration, each project was re-verified in this repository by placing
a reference's learner files over the newly rendered starter and running every
stage cumulatively with a local emulation of the test protocol:

- all tests passed for at least one reference per project (two for lisp-interpreter,
  json-parser, shell, and raytracer);
- every active starter of the 18 projects exits 1 with empty stdout and an
  `error: implementa …` message on the first test (the smoke rule);
- `pnpm check`, `pnpm test` (36/36), `pnpm schemas:check`, and
  `pnpm format:check` pass.

container-runtime's references pass 74/74 inside privileged Docker containers;
they were not re-run in this repository, which has no privileges.

`pnpm test:starters` was unreliable on the shared authoring machine because its
fixed 30-second build timeout killed compilations under heavy load. The same
smoke rule passed for every affected starter when applied without that timeout.
CI should run the full starter matrix before release.

## Required release checks

These assumptions could not be verified from this repository. Confirm them with
one cloud run per pattern before announcing the projects:

1. The sandbox allows binding and connecting on `127.0.0.1` (TCP and UDP),
   background processes, process groups, and signals between processes.
2. Images provide POSIX `sh` with `mktemp`, `dd`, `printf` that writes NUL bytes,
   `mkfifo`, `cmp`, `tail -c`, `yes`, `/proc`, and `/usr`. The pids test of
   container-runtime expects `/bin/sh` to be dash-like.
3. TypeScript starters for json-parser, lisp-interpreter, mini-compiler,
   raytracer, and vector-search-engine require Node `>=22.18`.
4. Timeouts were set generously (most stages 5–20 s, some 30 s). JVM and Python
   tracks start several processes per scenario in bittorrent, git, and sqlite-reader.
5. container-runtime needs user, PID, mount, UTS, IPC, and network namespaces plus
   a delegated cgroup v2 subtree. Its `readiness.json` states how to check this;
   until then it stays `soon`. Its harness fails early with an explicit
   `error: harness:` message when the privileges are missing.
6. macOS is still declared by most starters but was not exercised.

## Decisions for product review

These were taken to make contracts deterministic and honest. Each is documented
in the affected guides.

- **Scope narrowed or reworded:** shell drops Ctrl-Z/`fg`/`bg`; key-value-db
  compacts synchronously instead of in the background; thread-pool promises
  deterministic counters and time limits instead of latency/contention metrics;
  git drops tag objects; container-runtime builds its root from host directories
  plus layers instead of a registry image; json-parser prints one canonical form
  instead of accepting any equivalent serialization.
- **Simplifications:** dns-resolver is UDP-only without negative caching;
  bittorrent supports single-file torrents and never uploads; mini-compiler has
  no closures or strings; lisp-interpreter has integers only; vector-search-engine
  uses integer vectors and simple neighbor selection.
- **Normative detail in guides:** vector-search-engine shows the HNSW paper's
  SEARCH-LAYER and INSERT pseudocode, raytracer states exact formulas, and
  lisp-interpreter gives its prelude verbatim, because exact outputs depend on
  them.
- **Track parity helpers:** Rust starters ship small documented helpers where Go
  and Python use their standard library (git: zlib, SHA-1, hex; key-value-db:
  CRC-32).
- **Ordering:** stage positions changed in git, grep, key-value-db, raytracer,
  redis, sqlite-reader, bittorrent, http-server, and container-runtime; new
  stages were added to coding-agent, grep, redis, and vector-search-engine.
  Learners with attempts on the previous revisions need a platform migration
  decision.
- **Language of messages:** error messages that are part of a contract are in
  English in both locales.

## Maintenance

No reference solution was added under `solutions/`. The reference
implementations, fixture generators, and oracles used for this work are kept
outside the repository by the maintainers who ran it; regenerating a contract
should start from them instead of editing expectations by hand.
