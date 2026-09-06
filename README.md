# Shipcode Challenges

Editorial source of truth for [Shipcode](https://github.com/shipitcodes/shipcode)
projects. This repository contains every published and upcoming project, its
translations, milestones, stages, test contracts, and versioned starter
sources.

The Shipcode application does not read this repository at runtime. Every
validated change is compiled into a canonical catalog and published to
Postgres. Starter sources are packaged deterministically, uploaded directly to
Supabase Storage with short-lived signed URLs, and activated transactionally by
Shipcode after their size and SHA-256 digest are verified.

## Workflow

```bash
pnpm install
pnpm check
pnpm export -- dist/catalog.json
```

1. Create a branch.
2. Modify one project under `challenges/`.
3. Run `pnpm check`.
4. Open a pull request and review the editorial diff.
5. Merge the pull request into `main`.
6. Run the `Publish content` workflow when the release is ready.

Never reuse a `stableKey`. A title, public slug, or position may change, but the
identity of a published milestone, stage, or test is permanent. Keep retired
starter versions in the repository: they are immutable historical inputs for
existing attempts.

See [CONTRIBUTING.md](CONTRIBUTING.md) and the
[example project](templates/challenge/challenge.json).

## Publication configuration

The protected GitHub environment `production-content` requires this secret:

- `CONTENT_SYNC_SECRET`: the same HMAC secret configured in Vercel.

Secrets are never available to pull request workflows.
