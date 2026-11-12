# Shipcode Challenges

[![Validate content](https://github.com/shipitcodes/challenges/actions/workflows/validate.yml/badge.svg)](https://github.com/shipitcodes/challenges/actions/workflows/validate.yml)

Editorial source of truth for [Shipcode](https://github.com/shipitcodes/shipcode)
projects. This repository contains every published and upcoming project, its
translations, milestones, stages, test contracts, and versioned starter
sources.

The Shipcode application does not read this repository at runtime. Every
validated change is compiled into a canonical catalog and published to
Postgres. Starter sources are packaged deterministically, uploaded directly to
Supabase Storage with short-lived signed URLs, and activated transactionally by
Shipcode after their size and SHA-256 digest are verified. An optional
`challenges/<slug>/solutions/` tree is the base solution for a track. It is
published separately and is not part of the learner catalog.

## Workflow

```bash
pnpm install
pnpm test
pnpm check
pnpm export -- dist/catalog.json
```

1. Create a branch.
2. Modify one project under `challenges/`.
3. Run `pnpm test`, `pnpm check`, and `pnpm format:check`.
4. Open a pull request and review the editorial diff.
5. Merge the pull request into `main`.
6. Run the `Publish content` workflow when the release is ready.

Never reuse a `stableKey`. A title, public slug, or position may change, but the
identity of a published milestone, stage, or test is permanent. Keep retired
starter versions in the repository: they are immutable historical inputs for
existing attempts.

See [CONTRIBUTING.md](CONTRIBUTING.md) and the
[example project](templates/challenge/challenge.json).
The public [project standard](docs/PROJECT_STANDARD.md) explains product
coherence, and [the release runbook](docs/RELEASING.md) covers production.
See the [beta readiness report](docs/BETA_READINESS.md) for how the rebuilt
projects are assessed, the remaining release checks, and the project still held
in preparation. The earlier
[readiness mitigation status](docs/CONTENT_READINESS_MITIGATION.md) is kept as
history.

## Requirements

- Node.js 22 or newer (see `.node-version`).
- pnpm 11.4.0, normally enabled with `corepack enable`.
- The native runtime for any starter you change.

## Open source

Code and repository tooling use Apache-2.0. Educational content and delivered
starter sources use CC BY-SA 4.0. See [LICENSE](LICENSE) for the exact boundary.
Participation is governed by [CONTRIBUTING.md](CONTRIBUTING.md),
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [GOVERNANCE.md](GOVERNANCE.md).
Use [SUPPORT.md](SUPPORT.md) to choose the correct support channel and
[SECURITY.md](SECURITY.md) for private vulnerability reports.

## Publication configuration

The protected GitHub environment `production-content` requires this secret:

- `CONTENT_SYNC_SECRET`: the same HMAC secret configured in Vercel.

Secrets are never available to pull request workflows.
