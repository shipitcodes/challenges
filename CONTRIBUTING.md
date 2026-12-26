# Contributing content

Thank you for improving Shipcode. Small corrections may go directly to a pull
request. Open a project proposal before investing in a new challenge, changing
the learner outcome, adding a language or locale, or revising an executable
contract.

By contributing, you agree that your work is licensed according to the
directory-level boundary in [LICENSE](LICENSE). Follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Local setup

Install Node.js 22 and pnpm 11.4.0, then run:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm test
pnpm check
pnpm format:check
```

When changing a starter, also run `pnpm test:starters -- --track=<track>`. Add
`--allow-missing` only for local exploration; CI must provide the runtime.

Project documentation is written in English. Product content and editorial code
comments are written in neutral Mexican Spanish. Technical identities such as
slugs, stable keys, and test keys use lowercase words separated by hyphens.

## Repository structure

- `challenge.json`: language-independent project metadata.
- `content/<locale>.json`: localized project landing-page content.
- `milestones/<stable-key>/milestone.json`: milestone identity, order, and
  planned stage count.
- `milestones/<stable-key>/<locale>.json`: localized milestone content.
- `stages/<stable-key>/stage.json`: stage identity, slug, order, and milestone.
- `stages/<stable-key>/content/<locale>.json`: localized title, summary, and test labels.
- `stages/<stable-key>/guide.<locale>.md`: localized stage guide.
- `stages/<stable-key>/references.json`: optional URLs that change with the programming language. The guide cites them as `ref:<key>`.
- `stages/<stable-key>/tests.json`: language-independent executable contract.
- `starters/<challenge>/<track>/<version>/starter.json` and `template/`:
  immutable starter version and source files.

The files in the project’s `content/` directory define its locales. Each
milestone, stage and guide must cover exactly those locales. Keep the same
number of entries in each translated `overview`, `whatYouLearn` and
`prerequisites` list, and the same number of level-two sections per guide.
Run `pnpm check` to verify parity before submitting a pull request.

## Catalog tags

Tags identify concepts independently of language. Use lowercase English slugs
such as `agents`, `concurrency`, `processes`, and `approximate-search`; do not
create a second tag for the Spanish translation. The application owns the EN
and ES display labels in `messages/<locale>.json` under `challenges.tags`.
Add both labels in a companion application PR when introducing a new concept.
Historical Spanish tags remain accepted by the application's URL aliases.

## Challenge titles and summaries

Landing-page `content/<locale>.json` is the source for the visible H1, HTML
title, social title, and structured-data name. Use `Build your own {system}`
in English and `Construye tu propio {sistema}` in Spanish, adapting gender
and number naturally. `Build {system} from scratch` is also appropriate for
named algorithms such as SHA-256 and HMAC. Name the concrete result, such as
an HTTP server or a SQLite reader, rather than only its implementation detail.

Start summaries with `Build {system} from scratch` / `Construye {sistema}
desde cero`, followed by the mechanisms the learner implements. Keep each
summary distinct, concise, and faithful to the project's scope; do not add
prices or imply that a project in preparation can already be started. The
application adds `| Shipcode`, so do not include the brand suffix here.

## Guide Markdown

Write display math with `$$` on separate opening and closing lines, and keep
LaTeX commands intact (for example, `\neg`, not a newline followed by `eg`).
The compiler parses guide math and renders each formula with KaTeX before
exporting or publishing. Invalid formulas and unclosed display blocks fail
with the guide path and line number; fenced and inline code are excluded.

Use `{{language}}` for the selected programming language and `{{extension}}`
for its file extension without the dot. For example, `calc.{{extension}}`
renders as `calc.ts` for TypeScript and `calc.py` for Python. Shipcode expands
these tokens throughout stage guides, including code blocks. Keep literal
filenames when examples depend on a specific syntax or test fixture.

Stage guides support code, emphasis, lists, headings, ordinary links, and
explained references. To give a technical term a concise tooltip followed by an
official-documentation link, use the optional Markdown link title:

```markdown
[fork](https://man7.org/linux/man-pages/man2/fork.2.html "Creates a child process")
```

Localize the quoted explanation with the guide and prefer primary, official
documentation. A link without a title renders as a regular inline link.

When the destination depends on the programming language, keep the explanation
in the guide and put the URLs in `references.json`:

```markdown
[json.loads](ref:json-parse "Decodes a JSON document")
```

```json
{
  "json-parse": {
    "default": "https://www.json.org/json-en.html",
    "python": "https://docs.python.org/3/library/json.html",
    "go": "https://pkg.go.dev/encoding/json"
  }
}
```

Keys are kebab-case. Track keys must be languages declared on the project.
`default` covers any track without its own URL. Without `default`, every
declared language needs a URL. The same file serves every locale.

### Optional hints

Use a top-level quote with a plain-text title after `[!TIP]`, a blank quoted
line and the hint body. The web guide renders a disclosure and the CLI keeps
the Markdown readable. Keep the objective and required behavior visible.

```markdown
> [!TIP] How to inspect a request
>
> Use `model-requests` inside the test harness.
```

## Figures

Guides can show an image, a chart, or a diagram. The background of the guide is
dark, so figures need to stay readable on `#0a0b0c`.

```markdown
![Derivation tree](assets/derivation.svg "The parser groups tokens into a tree")

![Board photo](https://example.com/board.webp "Board with the bus marked")
```

```chart
type: bar
title: Comparisons to find a key
unit: operations
without index: 1000
with index: 12
```

```mermaid
---
title: From bytes to a value
---
flowchart LR
  bytes[Bytes] --> lexer[Lexer]
  lexer --> parser[Parser]
```

Local files live in `stages/<stable-key>/assets/`. Names are kebab-case plus
`svg`, `png`, `jpg`, `jpeg`, `webp`, or `gif`. Cite them as `assets/<file>`
from any locale. Alt text is required and belongs to that locale; the optional
quoted title is the visible caption. A stage can hold 8 images, 120 KB each and
400 KB in total. An uncited file, a missing file, or an SVG with scripts or
external references fails the check.

Charts are `bar` or `line`. A line chart needs at least two points, and neither
chart can have more than 12. Diagrams are [Mermaid](https://mermaid.js.org/).
Add `title` in the frontmatter or an `accTitle` line so the figure has an
accessible name. Only `https` image URLs render; `http`, `javascript`, and
`data` URLs are rejected. Images and diagrams are not part of the test contract.

## Compatibility rules

- Changing test inputs or expectations creates a new platform revision.
- Before changing a test contract, run `pnpm version:stage <challenge> <stage>`.
  This archives the previous `tests.json` under `revisions/<version>.json` and
  increments `stage.json.revisionVersion`. Edit only the current `tests.json`;
  historical contracts are immutable and excluded from formatting. The compiler
  exports the selected revision and requires every preceding archive.
- Retiring or reordering stages requires reviewing the effect on active attempts.
- Changing any starter file requires incrementing its version.
- Each startable language track requires exactly one active starter version.
- Retired starter versions stay in the repository and must not be edited.
- Files under `starters/**/template/` are excluded from repository-wide
  formatting because any byte-level change produces a different artifact.
  Format JSON in the new version before committing it: an active template
  cannot ship a minified, single-line JSON file.
- Renaming a `stableKey` retires the old entity and creates a different one.

Run `pnpm check` before opening a pull request. Do not include credentials,
`.shipcode/context.json`, compiled artifacts, or dependencies. Do not put
solutions in guides, tests, starters, or catalog content. A base solution may
live only under `challenges/<slug>/solutions/<track>/<stage-stable-key>/`.
Leaving `solutions/` out does not delete a reference that was already published.

## Project lifecycle

- `soon` announces a coherent project plan but may omit stages and starters.
- `beta` is complete and startable in every declared language, with equivalent
  locales and deterministic tests.
- `available` additionally requires editorial polish, portability, error-path
  coverage, starter smoke checks, and no unresolved major findings.

Changing status is a product decision. A passing schema check is necessary but
does not by itself establish release readiness.

Projects with unresolved readiness findings use `readiness.json`, containing a
`blockers` array of `{ key, reason, exitCriteria }` records, and remain `soon`.
The compiler refuses `beta`/`available` while blockers remain and refuses
acknowledgement-only `capability`/`status` tests in startable projects even if the
readiness file is removed. Closing a blocker requires evidence for its exit
criteria, not just deleting the record. `pnpm quality:report` distinguishes
planned stages from startable stages. This file is repository metadata and is
not added to the application catalog payload.

## Change classification

Classify the effect in your pull request:

- Editorial changes preserve every requirement and example.
- Curriculum changes alter prerequisites, scope, outcomes, or progression.
- Contract changes alter input, output, errors, timeouts, or tests and require a
  platform revision decision.
- Identity changes affect stable keys, slugs, or ordering and require maintainer
  review for existing attempts and links.
- Starter changes require a new immutable numeric version.

Do not edit a published test contract in place merely because the desired fix
looks obvious. Explain the compatibility impact and obtain approval first.

## Adding a project

1. Search existing titles, slugs, tags, mechanisms, and outcomes for overlap.
2. Define the learner, prerequisites, observable final program, limits, and
   non-goals in the proposal.
3. Copy `templates/challenge/`, replace every example value, and keep it `soon`
   until the full executable experience exists.
4. Build dependency-ordered milestones and cumulative stages. Every locale must
   exist at the project, milestone, and stage layers.
5. Define language-neutral black-box tests through stdin, stdout, stderr, and
   exit status.
6. Add one active starter for every declared language before moving to `beta`.

## Adding or changing a starter

The canonical path is
`starters/<challenge>/<track>/<version>/{starter.json,template/}`. The manifest
path, slugs, and version must agree. A template contains `shipcode.yml`, a
README, and the smallest runnable but deliberately unfinished scaffold.

For any byte or compatibility change:

1. Copy the latest relevant version to `max(existing versions) + 1`.
2. Mark the new manifest active and the former active manifest retired.
3. Change only the new version's template. Never edit a retired template.
4. Render representative placeholder values in a temporary copy.
5. Run the exact build/run commands and `pnpm test:starters -- --track=<track>`.

## Pull request review

Keep changes focused and explain learner-visible behavior. Reviewers check
structural validity, semantic consistency, locale and track parity, historical
compatibility, solution leakage outside `solutions/`, native starter execution,
and release impact.
Merging never authorizes production publication; that remains a separate,
protected manual action.
