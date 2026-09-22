# Content clarity and development readiness audit

Historical baseline. See [the mitigation status](CONTENT_READINESS_MITIGATION.md)
for corrections, enforced containment, and work still required to enable projects.

Audit date: 2026-09-22. Scope: the complete repository catalog and its active
starters. This is an audit, not a release approval or a curriculum migration.

**The catalog is structurally complete, but it is not ready to be presented as
a uniformly completable set of projects.** Several contracts reject correct
implementations; six projects can pass every published assertion without
implementing their advertised functionality. Improving prose alone will not
resolve these issues.

## Coverage and verification

- Inventoried all 22 projects, 81 milestones, 201 stages, 402 localized guides,
  3,837 test cases, and 70 starter manifests. All projects are `beta`, with Spanish
  and English content and active starters for every declared track.
- Checked structure and localization coverage across the entire catalog.
  Inspected landing promises, stage objectives, guide instructions, executable
  contracts, and starter boundaries, with targeted semantic reproductions.
- Scanned all guide JSON examples, allowing both indented fences and NDJSON.
  Four examples are invalid; NDJSON examples are not counted as invalid JSON.
- Compared every assertion in the six capability-only projects with a deliberately
  nonfunctional response generator. All 1,533 assertions matched.
- Recomputed all successful SHA-256, HMAC, and signed-token cases using Python's
  standard library; independently reproduced the failing HMAC case in Node.
- Recomputed successful DNS name-compression cases, five grep stage families,
  and all seven successful neural training/inference cases against the described
  algorithms. Findings are below; the seven neural cases matched numerically.

| Check                                   | Result                                                |
| --------------------------------------- | ----------------------------------------------------- |
| `pnpm check`                            | Passed: 22 projects, 201 stages, 70 starter manifests |
| `pnpm test`                             | Passed: 7 repository tests                            |
| `pnpm schemas:check`                    | Passed: 10 current schemas                            |
| `pnpm format:check`                     | Passed before adding this report                      |
| `pnpm quality:report`                   | All declared project tracks have an active starter    |
| `pnpm test:starters -- --allow-missing` | 64 checked; 2 skipped because Zig is unavailable      |

The skipped tracks are `grep/zig` and `shell/zig`. Four of the 70 manifests are
retired, leaving 66 active starters. Native checks ran in this Linux environment;
macOS and other architectures were not exercised.

These results do **not** mean 3,837 learner tests passed against complete project
implementations. Repository tests validate catalog structure and packaging.
Starter smoke checks compile/start intentionally unfinished scaffolds. No
end-to-end learner attempt was run through the deployed Shipcode application.
External links, current provider/model availability, and rendered Markdown in
the application were not verified. Semantic review used targeted reproductions,
not a complete independent implementation of every project.

## Findings requiring correction before readiness approval

### F01 — Blocking: six projects assess acknowledgements instead of capabilities

Affected: `git`, `key-value-db`, `mini-compiler`, `raytracer`, `shell`, and
`sqlite-reader`: **73 stages and 1,533 tests**, including 1,314 successful cases.

For example, [shell read-command tests](../challenges/shell/stages/read-command/tests.json)
send `{"op":"read-command","fixture":"representative"}` and expect only
`{"capability":"read-command","status":"ok"}`. Other cases change the fixture
name, not the command to tokenize. The [guide](../challenges/shell/stages/read-command/guide.es.md)
asks the learner to tokenize a command that the request does not provide.

The same problem appears in [SQLite header](../challenges/sqlite-reader/stages/database-header/tests.json),
[Git initialization](../challenges/git/stages/init-repository/tests.json),
[key-value storage](../challenges/key-value-db/stages/memory-store/tests.json),
[compiler tokens](../challenges/mini-compiler/stages/tokens/tests.json), and
[raytracer vectors](../challenges/raytracer/stages/vectors/tests.json).
The contract does not deliver the fixture contents or assert the intended
observable result. The current [test schema](../scripts/schema.mjs) has stdin,
stream assertions, and exit codes, with no fixture-file setup field.

Reproduction: parse the request, accept the stage operation with a nonempty
fixture name, return the fixed capability/status object, and reject malformed
JSON, unknown operations, and missing fixtures with `error`/exit 1. Comparing
these responses to every published assertion gives **1,533 / 1,533 matches**,
without filesystem, compiler, database, graphics, or process functionality.

Required remediation: replace these acknowledgements with concrete data and
observable results. Examples: command text → tokens; database bytes → decoded
header; source → tokens with spans; vector operands → calculated vector; storage
actions → returned values. Define actual filesystem/process integration where
the promise requires it. This is executable-contract and curriculum work that
needs a platform revision, not an editorial patch.

### F02 — Blocking: HMAC's representative input and digest disagree

The [HMAC representative test](../challenges/hash-functions/stages/hmac/tests.json)
contains **19 bytes of `0b`**, but expects
`b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`.
The actual HMAC-SHA256 for the supplied key and `Hi There` is
`6f34c39f65122a260432cec53fc435a90ac628609c3a3986c7ae80f9df8dd5b7`.
Python and Node independently agree. The expected digest results from using
20 bytes of `0b`. Both localized guides repeat the inconsistent example.

Required remediation: decide whether to correct the key or the digest, then
update both guides and revise the executable contract. The other successful
HMAC cases and the successful SHA-256/signed-token cases matched the independent
calculation.

### F03 — Blocking: DNS compression expectations contradict the packet bytes

In [name-compression tests](../challenges/dns-resolver/stages/name-compression/tests.json):

- `representative-case`: the pointer at offset 21 is `c00c`, pointing to byte 12.
  Byte 12 starts `com`, so the decoded name is `com`, not `www.example.com`.
  The input offset itself is valid. The guide repeats the wrong expected name.
- `case-08`: the decoded name is correct, but the next offset is **22**, not 21.

Required remediation: correct packet/expectation pairs together with both
localized examples and review the revision impact. Do not teach an offset
exception merely to satisfy the current tests.

### F04 — Blocking: grep rejects results required by its own search contract

In [literal-search](../challenges/grep/stages/literal-search/tests.json), `case-18`
searches for `match` in `match\nnomatch\n` but expects only `match`. The
[guide](../challenges/grep/stages/literal-search/guide.es.md) requires substring
matching, so both lines must be returned.

In [recursive-search](../challenges/grep/stages/recursive-search/tests.json),
`representative-case`, `case-06`, and `case-18` use literal backslash-u text
instead of a decoded NUL character in purported binary files. The guide says to
skip files containing a NUL character. These fixtures therefore require skipping
ordinary text that contains the requested pattern.

Required remediation: correct the literal-search expectation and the binary
fixture encoding under a contract revision. Keep bytes, JSON escaping, and
display notation distinct in the examples.

### F05 — Blocking: generational GC collects a directly rooted object

The [generational representative case](../challenges/garbage-collector/stages/generational/tests.json)
has `roots: [1]` and `young: [[1,1],[2,3]]`, but expects `collected: [1]`.
The [guide](../challenges/garbage-collector/stages/generational/guide.es.md)
describes collecting young objects without live references, yet its example
collects a direct root. This contradicts its own liveness explanation and the
preceding roots/mark stages.

Required remediation: establish reachability before age/promotion, explicitly
define when age increments, and align guides and tests. Review the complete
stage, not only the representative output.

### F06 — Major: project promises do not reach a runnable integrated artifact

There is a recurring gap between useful component exercises and the promised
finished system:

| Project             | Promise                                                              | Current exercise boundary                                                           | Missing completion evidence                                             |
| ------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `http-server`       | TCP server usable with curl/browser                                  | JSON operations for parsing, scheduling, and connection policy                      | Socket binding/accept loop and an integrated client request             |
| `redis`             | Multi-client TCP server and periodic disk snapshots                  | JSON command arrays and returned snapshot records                                   | Real client isolation, RESP over sockets, write/restart/restore         |
| `dns-resolver`      | UDP resolver with several record types and root-server resolution    | Header fields, A RDATA, next-hop selection, supplied CNAME records                  | Integrated queries/delegation and promised record decoders              |
| `bittorrent`        | Functional peer-to-peer downloading client                           | Pre-supplied metadata, peers, blocks, and scheduling inputs                         | Torrent infohash integration, tracker/peer exchange, completed download |
| `container-runtime` | Linux namespaces, rootfs, cgroups, capabilities                      | Strings describing flags, steps, and intended writes                                | Actual process isolation and resource-limit enforcement                 |
| `thread-pool`       | Reusable concurrent pool and measured contention                     | Tasks already include their expected output; several operations return declarations | Task execution, synchronization, shutdown, and meaningful measurements  |
| `grep`              | Unix CLI with flags, files, recursion, and compatible exit codes     | JSON requests/results, including an `exit` field                                    | Argument parsing, file/stdin integration, actual process exit behavior  |
| `coding-agent`      | Development agent communicating with a model and editing a workspace | Pre-supplied `model_turns` and an in-memory file map                                | Explicit bridge to model responses and a real CLI/file workflow         |

Evidence examples:
[HTTP landing](../challenges/http-server/content/es.json),
[HTTP first stage](../challenges/http-server/stages/http-response/guide.es.md),
[Redis snapshot](../challenges/redis/stages/snapshot/guide.es.md),
[container root plan](../challenges/container-runtime/stages/pivot-root/guide.es.md),
[thread workers](../challenges/thread-pool/stages/workers-and-tasks/guide.es.md),
[agent loop](../challenges/coding-agent/stages/agent-loop/guide.es.md).

Required remediation: preserve the advertised destination and add the missing
integration path and deterministic local acceptance. If the intended product is
instead a simulator/component lab, that is an explicit product-scope decision;
do not silently narrow the landing promise to fit existing tests.

### F07 — Major: vector index construction does not explain construction

The [HNSW build guide](../challenges/vector-search-engine/stages/hnsw-build/guide.es.md)
instructs the learner to save `m`/`seed` and set `indexed = true`. It does not
specify level generation, entry-point selection, neighbor selection/pruning, or
the seeded random procedure. The next stage nevertheless requires graph
navigation and an exact `visited` count.

The [tests](../challenges/vector-search-engine/stages/hnsw-build/tests.json)
check acknowledgements, counters, and invalidation. The approximate examples
use tiny datasets where exact scanning can return the same neighbors and visited
count. These examples do not establish that the central graph mechanism exists.

Required remediation: describe a reproducible simplified graph algorithm,
define what `visited` counts, and assess behavior that distinguishes the index
from a full scan. Document deletion invalidation, ties, empty stores, and
`k` larger than the eligible set.

### F08 — Major: JSON semantic freedom conflicts with exact-text assertions

The [JSON object guide](../challenges/json-parser/stages/json-objects/guide.es.md)
disclaims semantic evaluation of key order and warns against assuming maps
serialize in one order. Tests nevertheless require `stdout_equals` with one
specific order. The numbers guide permits standard serializers and reasonable
numeric representation, but [number tests](../challenges/json-parser/stages/json-numbers/tests.json)
require, for example, `1000` rather than `1000.0` for `1e3`.

This affects cross-language fairness. For example, Python's default float
serialization and Go's map serialization can differ from the expected text
while representing the same value. Several other projects also show pretty JSON
examples without defining the exact compact serialization, key order, and
numeric rules enforced by their tests.

Required remediation: choose semantic comparison in the runner or a complete,
explicit canonical serialization contract. Do not silently remove semantic
freedom from the guide just because the present matcher is byte-sensitive.
The runner implementation is outside this repository; confirm the deployed
comparison behavior before choosing a migration.

### F09 — Major: conflicting instructions and missing boundary rules

- [grep pattern summary](../challenges/grep/stages/pattern-syntax/content/es.json)
  says not to delegate to the language regex engine, while
  [both guides](../challenges/grep/stages/pattern-syntax/guide.es.md) instruct use
  of the built-in engine (`new RegExp` in Spanish). Resolve the intended learning
  requirement and preserve it in both locales.
- [Thread work-stealing](../challenges/thread-pool/stages/work-stealing/guide.es.md)
  says to take the first task from the longest queue. `case-04` instead expects
  no steal for `[[1],[2],[]]`; no minimum queue size is stated. Define eligibility
  and tie-breaking before asking the learner to infer them from failures.
- [Regex literal matching](../challenges/regex-engine/stages/literal-and-dot/guide.es.md)
  initially excludes newlines from dot matching, but the implementation steps
  and acceptance criteria allow any character. Define the rule consistently.
- [Regex NFA](../challenges/regex-engine/stages/nfa-simulation/guide.es.md)
  asks the learner to emit the constant `stepsAtMost: 5000`. That declaration
  does not measure work performed. Define the intended complexity evidence.
- [DNS TTL guide](../challenges/dns-resolver/stages/ttl-cache/guide.es.md)
  uses `queryTime <= expiresAt`; explicitly settle the exact-expiry boundary
  rather than leave the meaning of expiration implicit.

Required remediation: record each contract decision and propagate it through
stage summaries, both guides, test labels, and revised assertions as needed.

### F10 — Major: runnable examples and prerequisite support need attention

- [HTTP POST Spanish](../challenges/http-server/stages/post-json/guide.es.md) and
  [English](../challenges/http-server/stages/post-json/guide.en.md) contain
  `"body": "{"name":"Ana"}"`, which is invalid JSON. Escape the embedded quotes.
- [Lisp tokenizer Spanish](../challenges/lisp-interpreter/stages/tokenizer/guide.es.md)
  and [English](../challenges/lisp-interpreter/stages/tokenizer/guide.en.md)
  show `""a b""` in the output tokens. Escape the embedded quotes.
- [SHA-256 compression](../challenges/hash-functions/stages/compression-round/guide.es.md)
  teaches only `Choice`; the following digest stage asks for the full
  compression algorithm. Add the missing state initialization, constants,
  round update, and feed-forward explanation or precise references.
- [Coding-agent Python README](../starters/coding-agent/python/1/template/README.md)
  and [TypeScript README](../starters/coding-agent/ts/1/template/README.md)
  are only a title and a starter sentence. They do not explain setup, entry
  point, local invocation, test command, or expected initial failure.
- Generic C/C++/Rust/Java starters require implementing a JSON-envelope boundary
  without a supplied parser or dependency setup. For projects whose topic is
  not JSON parsing, clarify permitted libraries and preparation so the first
  task is comparable across tracks.

The four JSON-example fixes preserve intended behavior. README/template changes
require new immutable starter versions. The parser-support issue is a track and
prerequisite risk, not evidence that a compiler or runtime is broken.

### F11 — Major: some guides supply the implementation instead of teaching it

The neural [training epoch](../challenges/neural-network/stages/training-epoch/guide.es.md)
and [model inference](../challenges/neural-network/stages/model-inference/guide.es.md)
guides provide essentially complete core loops in both Python and TypeScript,
including the final returned object. Thread-pool guides similarly instruct
copying supplied expected outputs and assigning success flags.

Required remediation: keep derivations, worked examples, small local techniques,
and debugging questions; replace complete assessed implementations with partial
scaffolds or focused hints. Preserve the excellent incremental vocabulary and
concrete mathematics where they help beginners.

## Per-project disposition

These are audit dispositions, not changes to catalog lifecycle status. “Review”
means remaining work before readiness approval, not a reproduced runtime defect.

| Project              | Stages | Tests | Disposition and next action                                                                                                                  |
| -------------------- | -----: | ----: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| bittorrent           |     12 |   252 | Major integration gap: connect metadata, tracker, peer protocol, and file assembly (F06); clarify bytes versus characters                    |
| coding-agent         |      7 |    52 | Major integration/onboarding gap: distinguish deterministic model fixtures from the real agent path; complete both READMEs (F06, F10)        |
| container-runtime    |      8 |   168 | Major scope gap: plans do not create containers; add Linux integration and state the execution prerequisites (F06)                           |
| dns-resolver         |      8 |   168 | Blocked by contradictory compression cases (F03); complete resolution/record-type integration (F06)                                          |
| garbage-collector    |      9 |   189 | Blocked by rooted-object collection (F05); connect simulated addresses and allocation/collection into one coherent heap model                |
| git                  |     12 |   252 | Blocked by acknowledgement-only contracts and undefined fixtures (F01)                                                                       |
| grep                 |      7 |   147 | Blocked by wrong substring and binary fixtures (F04); settle built-in regex policy and CLI integration (F06, F09)                            |
| hash-functions       |      7 |   147 | Blocked by HMAC vector (F02); fill compression teaching gap and explain constant-time verification (F10)                                     |
| http-server          |     10 |   210 | Major integration gap; fix invalid JSON in both locales (F06, F10)                                                                           |
| json-parser          |      7 |   126 | Major matcher/serialization conflict despite strong beginner progression (F08)                                                               |
| key-value-db         |     14 |   294 | Blocked by acknowledgement-only contracts; require observable writes, reads, restart recovery, and compaction (F01)                          |
| lisp-interpreter     |     11 |   231 | Fix invalid tokenizer output in both locales; clarify AST distinction between strings/symbols and language versus process errors (F10)       |
| mcp-server           |      5 |    13 | Review protocol boundaries: version negotiation, absent ID versus null, unknown resources/tools, argument rejection, and exact serialization |
| mini-compiler        |     16 |   336 | Blocked by acknowledgement-only contracts; provide source fixtures and observable compiler/VM results (F01)                                  |
| neural-network       |      6 |    39 | Numerically reproduced training cases match; reduce solution disclosure and explain half-MSE in training versus MSE in the loss stage (F11)  |
| raytracer            |      9 |   189 | Blocked by acknowledgement-only contracts; require numeric/geometric outputs and a deterministic image result (F01)                          |
| redis                |     10 |   210 | Major integration gap: TCP, multi-client event loop, and persistence are not established by the JSON exercises (F06)                         |
| regex-engine         |      8 |   168 | Resolve dot/newline rule and measurable NFA work; make grammar, captures, and replacement edge cases explicit (F09)                          |
| shell                |     12 |   252 | Blocked by acknowledgement-only contracts; define command input and observable child/pipe/job behavior (F01)                                 |
| sqlite-reader        |     10 |   210 | Blocked by acknowledgement-only contracts; supply database bytes and expected decoded/query results (F01)                                    |
| thread-pool          |      8 |   168 | Major concurrency gap and unstated stealing rule; avoid accepting declarations as execution evidence (F06, F09)                              |
| vector-search-engine |      5 |    16 | Major graph-construction and deterministic traversal specification gaps (F07)                                                                |

## Editorial opportunities across the catalog

1. **Give the learner one clear starting contract.** At the first practical stage,
   state one-document versus NDJSON input, process lifetime, preserved state,
   output format, error channel, exit code, allowed libraries, and a complete
   local invocation. Explain that an unfinished starter initially fails tests.
2. **Show what gets reused.** Start each stage with “You already have X; now add Y”
   and specify which earlier operations must continue working. End with an
   integration exercise that produces the artifact promised on the landing page.
3. **Make boundaries discoverable.** Explain malformed input, missing fields,
   empty collections, tie-breaking, byte/character units, and size/depth limits
   where they affect assessment. Avoid making tests the only specification.
4. **Teach in language-neutral terms.** Several guides use `Math`, `BigInt`,
   `.shift()`, and JavaScript-specific operators even for tracks without
   JavaScript. Identify these as pseudocode or provide the relevant language
   reference; distinguish an algorithm from an implementation-specific API.
5. **Keep terms and examples natural in each locale.** Prefer clear Mexican
   Spanish, introduce terms such as worker, backpressure, and fixture at first
   use, and replace a fixture name with actual data wherever learners need it.
   Translation completeness alone does not establish semantic parity.
6. **Repair mathematical presentation.** Examples include bare `ge`, `sigma`,
   `sqrt`, `cdot`, and `cap` in several formulas. Confirm supported rendering in
   the application and use readable plain-text formulas when needed.
7. **Improve diagnostics, not just case counts.** Use labels that identify the
   observable behavior. Eighteen variants of a fixed acknowledgement do not
   establish broader coverage; a smaller set of meaningful cases is stronger.
8. **Validate effort estimates with users.** Treat beginner/6-hour estimates as
   hypotheses until learners complete setup, implementation, and debugging in
   both tracks. This is an editorial/product recommendation, not a measured
   finding that a particular estimate is wrong.

## Remediation order and acceptance gates

1. **Repair demonstrably incorrect contracts first:** HMAC, DNS compression,
   grep, and generational GC. Reproduce the corrected examples independently.
2. **Replace the six acknowledgement-only curricula's assessment boundaries.**
   Define concrete fixtures and results before expanding prose or test counts.
3. **Complete promised integration and deterministic index behavior.** Keep
   external-service dependencies out of assessment; local controlled peers and
   injected model responses are useful when the real integration is also taught.
4. **Resolve serialization and language parity at the product/runner boundary.**
   Specify how equivalent JSON and numeric outputs are assessed.
5. **Apply editorial repairs in both locales and version affected starters.**
   Include runnable examples, guided debugging, and clear completion criteria.
6. **Revalidate as a learner:** native starter checks for every declared runtime,
   complete representative attempts, cumulative regression checks, and review of
   rendered content. Only then reassess lifecycle readiness.

Contract changes require a revision/migration decision:
[the compiler currently emits revision version 1](../scripts/compiler.mjs), and
[CONTRIBUTING](../CONTRIBUTING.md) treats changed test inputs/expectations as a
platform revision. Template changes require new immutable starter versions.

No learner content, assertions, starter bytes, identities, lifecycle states, or
publication settings were changed in this audit. The only repository addition
is this report. Findings are proposed remediation, not applied fixes.
