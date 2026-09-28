# Project lifecycle and release readiness

Use this reference for status changes, release reviews, exports, or publishing work.

## `soon`

Use while the concept and curriculum are announced but the executable experience is incomplete. At minimum, metadata, every landing locale, and at least one coherent milestone are required by the compiler. Before treating the project as product-ready planning, also verify the charter, final contract, stage plan, language feasibility, difficulty, and estimate.

Do not use `soon` to hide contradictions or preserve a public date that the content cannot meet.

For a new `soon` project, `publishedAt` is the approved catalog announcement/publication date required by the current schema, not an inferred completion date. Use a date supplied or clearly approved by the requester or repository policy. Do not copy the template date or silently use today's date; if no approved value exists, request it before committing metadata.

## `beta`

Use when learners can complete the full project and feedback is still expected to refine teaching or edge cases. Required readiness:

- every declared stage exists and stage counts agree;
- all locales are complete and behaviorally equivalent;
- tests cover the intended cumulative contract deterministically;
- each declared language has exactly one active, runnable starter;
- guides, tests, and starters agree on I/O and requirements;
- identities and expected revision implications have been reviewed;
- repository validation and appropriate native starter checks pass.

## `available`

Use when the beta experience is editorially polished, stable enough for broad use, and known feedback has been addressed. In addition to beta gates, verify terminology, examples, difficulty, effort estimate, cross-language parity, error-path coverage, portability, and absence of unresolved major findings.

`available` does not mean immutable, but later behavioral and starter changes must honor compatibility and versioning rules.

## Pre-merge review

Run:

```bash
pnpm check
pnpm format:check
```

Do not format `starters/**/template/` merely to satisfy repository style; those files are artifact bytes and are excluded intentionally. Review the complete diff for identity changes, test exactness, locale/track parity, retired-version mutations, secrets, solutions outside `solutions/`, dependencies, and generated output.

If an export is requested for inspection, use an explicit temporary or requested output path and do not commit it unless asked. `pnpm export -- <path>` compiles the canonical catalog but does not publish it.

## Publication

Production publishing is intentionally manual through the `Publish content` GitHub workflow. It compiles the catalog, publishes reference solutions stage by stage, packages every starter deterministically, signs requests, uploads missing artifacts without overwrite, and finalizes their metadata. Shipcode's solutions route must be deployed before the first `solutions/` tree is published. A repository with no reference solutions does not call it.

Never run `pnpm publish`, trigger the workflow, upload artifacts, or change production state solely because content is ready. Obtain explicit authorization for the external mutation and confirm the intended revision. Never expose or request secret values in committed files or logs.

After an authorized publish, report the revision and any rejected catalog or starter artifact precisely. Do not retry repeated rejections blindly; diagnose schema, digest, size, activation, or server response first.
