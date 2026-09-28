---
name: author-shipcode-projects
description: Create, expand, translate, or revise Shipcode challenges under challenges/, including project metadata, landing content, milestones, stages, guides, and executable test contracts. Use for editorial project work in this repository; use manage-shipcode-starters for starter templates and starter versioning.
---

# Author Shipcode Projects

Create projects that teach one coherent technical system through incremental, independently testable stages. Treat the repository as the editorial source of truth and preserve published identities.

For new projects, broad redesigns, lifecycle changes, or consistency audits, load `standardize-shipcode-projects` first and use its product charter and cross-artifact consistency model. This skill owns the detailed editorial implementation.

## Before editing

1. Read `README.md`, `CONTRIBUTING.md`, and the target project's existing files.
2. Before creating a project, search all existing projects for the same slug, mechanism, or artifact. Inspect `templates/challenge/` for minimum shape, but use `challenges/json-parser/` only as a complete structural example.
3. Read [references/project-structure.md](references/project-structure.md) for any structural or metadata change.
4. Read [references/editorial-guide.md](references/editorial-guide.md) when writing or translating learner-facing content.
5. Read [references/stages-and-tests.md](references/stages-and-tests.md) when adding or changing stages, guides, or tests.

Stage guides support a deliberately small Markdown subset: formatting, lists,
code, math, explained links, images, charts, and Mermaid diagrams. The
stages-and-tests reference documents explained links and figures.

## Workflow

1. Determine whether the request changes identity, localization, curriculum, or executable behavior. Do not silently broaden one kind of change into another.
2. Draft the project arc before filling files: learner outcome, prerequisites, milestone progression, and the observable contract shared by every language track.
3. Create or update the smallest coherent file set. Every locale present in `content/` must also exist for every milestone and stage guide/content file.
4. Keep metadata language-independent. Write repository documentation in English. Write product content and editorial code comments in neutral Mexican Spanish unless the request explicitly includes another locale; translations should read naturally rather than mirror sentence structure.
5. Keep tests black-box and language-neutral. Test behavior visible through stdin, stdout, stderr, and exit status—not internal APIs or implementation choices.
6. Run `pnpm check`. If formatting-relevant files changed, also run `pnpm format:check`; never bulk-format `starters/**/template/` as part of project editorial work.
7. Review the diff for pedagogical continuity, locale parity, accidental identity changes, and solution leakage.

For a `soon` project that intentionally omits stages or starters, treat milestone `stageCount` values as a plan. Landing content may describe the intended final artifact but must not imply that learners can start now. Confirm the intentionally incomplete layers in the handoff.

## Non-negotiable invariants

- Never reuse or rename a published `stableKey`. A rename creates a different entity.
- Folder names must equal their challenge, milestone, and stage identity fields where the compiler requires it.
- Positions must be unique across all milestones and across all stages in a challenge.
- `testLabels` must contain exactly the keys in that stage's `tests.json`, including the empty-object case for a reading stage.
- `available` and `beta` projects must contain exactly the total number of stages declared by their milestones and must have one active starter for each language.
- A test input or expected-output change is a platform revision. Flag it explicitly; do not treat it as copy editing.
- Do not add credentials, `.shipcode/context.json`, dependencies, generated catalogs, or build artifacts.
- Do not put solutions in guides, tests, starters, or catalog content. The only allowed solution tree is `challenges/<slug>/solutions/<track-slug>/<stage-stable-key>/`, and only for stages that run tests. A project without `solutions/` keeps the reference already published.

When a request also needs starter work, finish the language-independent challenge contract first, then use `manage-shipcode-starters` for each language track.
