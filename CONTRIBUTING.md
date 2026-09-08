# Contributing content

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
- `stages/<stable-key>/tests.json`: language-independent executable contract.
- `starters/<challenge>/<track>/<version>/starter.json` and `template/`:
  immutable starter version and source files.

## Guide Markdown

Stage guides support code, emphasis, lists, headings, ordinary links, and
explained references. To give a technical term a concise tooltip followed by an
official-documentation link, use the optional Markdown link title:

```markdown
[fork](https://man7.org/linux/man-pages/man2/fork.2.html "Creates a child process")
```

Localize the quoted explanation with the guide and prefer primary, official
documentation. A link without a title renders as a regular inline link.

## Compatibility rules

- Changing test inputs or expectations creates a new platform revision.
- Retiring or reordering stages requires reviewing the effect on active attempts.
- Changing any starter file requires incrementing its version.
- Each startable language track requires exactly one active starter version.
- Retired starter versions stay in the repository and must not be edited.
- Files under `starters/**/template/` are excluded from repository-wide
  formatting because any byte-level change produces a different artifact.
- Renaming a `stableKey` retires the old entity and creates a different one.

Run `pnpm check` before opening a pull request. Do not include solutions,
credentials, `.shipcode/context.json`, compiled artifacts, or dependencies.
