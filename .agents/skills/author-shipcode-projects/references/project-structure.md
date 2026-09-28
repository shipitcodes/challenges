# Project structure and schemas

Use this reference for additions or changes to paths, metadata, locales, milestones, or publication state. The executable source of truth is `scripts/schema.mjs`, `scripts/compiler.mjs`, and `scripts/solutions.mjs`; re-read them if this reference and code diverge.

## Canonical tree

```text
challenges/<challenge-slug>/
├── challenge.json
├── content/
│   ├── es.json
│   └── en.json                 # when English is offered
├── milestones/
│   └── <milestone-stable-key>/
│       ├── milestone.json
│       ├── es.json
│       └── en.json
├── stages/                     # required in full for beta/available
│   └── <stage-stable-key>/
│       ├── stage.json
│       ├── tests.json
│       ├── content/<locale>.json
│       ├── guide.<locale>.md
│       └── references.json           # optional, shared across locales
└── solutions/                  # optional reference solution, not learner content
    └── <track-slug>/
        └── <stage-stable-key>/
            └── <project files>
```

The challenge directory must equal `challenge.json.slug`. Milestone and stage directories must equal their `stableKey`. Technical identifiers are lowercase kebab-case, at most 80 characters.

## `challenge.json`

- `category`: `systems`, `networking`, `databases`, `languages`, `tooling`, `concurrency`, `graphics`, or `security`.
- `difficulty`: `beginner`, `intermediate`, `advanced`, or `expert`.
- `tags`: at least one kebab-case identifier.
- `languages`: at least one slug declared in `technologies.json`.
- `estimatedHours`: positive integer for the whole project.
- `status`: `soon`, `beta`, or `available`.
- `publishedAt`: ISO date (`YYYY-MM-DD`). Do not invent or update release dates without a content decision.
- `defaultLocale`: must have a matching file under `content/`.

The filenames in `content/*.json` define the complete locale set. Every milestone needs `<locale>.json`; every stage needs `content/<locale>.json` and `guide.<locale>.md` for every one of those locales.

`references.json` is optional and shared by every locale. A guide cites a key with `[label](ref:key "tooltip")`. Each key maps track slugs (and an optional `default`) to `http` or `https` URLs. Track slugs must belong to `challenge.json` `languages`. Without `default`, every declared language needs a URL.

## Landing content

Each `content/<locale>.json` is strict and contains:

- `title` and `summary`;
- `overview`: one or more paragraphs;
- `whatYouBuild`: concrete end product and contract;
- `whatYouLearn`: one or more specific skills;
- `whyItMatters`: practical transfer value;
- `prerequisites`: one or more honest prerequisites.

Do not add unrecognized fields; schemas use strict objects.

## Milestones

`milestone.json` contains `stableKey`, globally unique positive `position` within the challenge, and nonnegative `stageCount`. The localized file contains only `title` and `description`.

Milestones should represent meaningful capability boundaries, not arbitrary equal-sized buckets. `stageCount` describes stages assigned through `stage.json.milestoneKey`; for `beta` and `available`, the sum must equal the number of stage directories.

## Stages

`stage.json` contains:

- permanent `stableKey`;
- public kebab-case `slug`;
- globally unique positive `position` within the challenge;
- an existing `milestoneKey`;
- `optional` boolean.
- `revisionVersion`: positive integer, default 1. Increment through
  `pnpm version:stage` before authorized test-contract edits; preserve earlier
  `revisions/<version>.json` files unchanged.

The localized stage content contains `title`, `summary`, and `testLabels`. Stage positions are global across the project, not restarted for each milestone.

## Reference solutions

`solutions/` is optional. Omit the directory when the project has no base solution: publication then leaves any already published reference untouched.

When the directory exists, it is the complete reference for that project:

- One folder per language in `challenge.json` `languages`. The folder name is the track slug. A missing language folder publishes an empty track and removes that track's reference rows from the active version.
- Inside a track, each folder name is a stage `stableKey`. Publication sends the public `slug` from `stage.json`.
- Files under the stage folder are the project relative to its root. Text only. No symlinks, secrets, `.git`, `node_modules`, or other blocked paths. Caps are 200 files, 64 KB per file, and 256 KB per stage.
- A reading stage (`tests.json` has no tests) must not have a solution folder.
- An unknown stage folder, a binary, or a file over the cap fails `pnpm check`.

The learner catalog does not include these files. Guides, tests, and starters still must not contain a solution. Community attempt snapshots are not stored in this repository.

## Publication implications

- `soon` may declare the curriculum before all stages exist.
- `beta` and `available` are startable: all declared stages and active starters for every language are mandatory.
- `readiness.json` records blockers (`key`, `reason`, `exitCriteria`); projects
  with open blockers must remain `soon`. It is source-only metadata.
- Slugs and positions may be edited only after considering existing links and active attempts. Stable keys are permanent identities.
