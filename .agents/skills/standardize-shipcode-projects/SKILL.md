---
name: standardize-shipcode-projects
description: Design, audit, standardize, or maintain Shipcode projects end to end across concept selection, curriculum, metadata, localization, executable contracts, language tracks, starters, lifecycle states, review, and release readiness. Use for cross-cutting project decisions, consistency reviews, new-project planning, and changes spanning more than one content subsystem.
---

# Standardize Shipcode Projects

Treat a Shipcode project as one versioned learning product, not a collection of independent files. Its promise, curriculum, executable contract, translations, and starter experiences must describe the same system at the same difficulty level.

## Scope and routing

Use this skill first for a new project, a broad revision, a consistency audit, lifecycle changes, or any request that crosses editorial content, tests, and starters.

- Read [references/product-standard.md](references/product-standard.md) for concept selection, scope, difficulty, pedagogy, and the shared project contract.
- Read [references/consistency-model.md](references/consistency-model.md) whenever two or more artifacts must agree or when reviewing an existing project.
- Read [references/lifecycle-and-release.md](references/lifecycle-and-release.md) for `soon`/`beta`/`available` transitions, compatibility, review, export, or publication.
- Read [references/change-classification.md](references/change-classification.md) before modifying an existing project, especially when the request sounds small.
- Read [references/audit-and-autofix.md](references/audit-and-autofix.md) for audits, reviews, cleanup requests, or instructions to fix “safe” issues.

Then use the specialized skill that owns the implementation details:

- `author-shipcode-projects` for landing content, milestones, stages, guides, localization, and test contracts.
- `manage-shipcode-starters` for manifests, language scaffolds, template bytes, requirements, activation, and immutable versioning.

For cross-cutting work, apply this skill throughout and load both specialized skills. Settle the language-independent behavior before writing tests or starters.

## Canonical decision order

1. For a new-project request, search existing slugs, titles, tags, summaries, and artifact types for an equivalent or overlapping project.
2. Define the learner and the capability they will build.
3. Define the final observable program contract independent of language.
4. Bound prerequisites, difficulty, time, exclusions, and safety constraints.
5. Decompose the capability into dependency-ordered milestones and cumulative stages.
6. Define stage-level observable acceptance contracts.
7. Write localized learner content from that model.
8. Create equivalent language starters that expose the same contract without solving it.
9. Verify structural, editorial, behavioral, locale, and track consistency.
10. Change lifecycle status only when its readiness gate is satisfied.

If an equivalent project exists, do not create a duplicate and do not assume authority to modify the existing project. Report the collision and ask whether to revise it or pursue a materially distinct scope. Unambiguously additive, non-destructive work may continue only when it still fulfills the request.

If a later step reveals a contradiction, repair the earliest incorrect decision and propagate it forward. Do not weaken downstream tests or copy to conceal an upstream design problem.

## Sources of truth

When guidance conflicts, use this precedence:

1. current schemas and compiler/validator behavior in `scripts/`;
2. permanent compatibility rules in `README.md` and `CONTRIBUTING.md`;
3. the target project's established public contract and published identities;
4. these skills and their references;
5. neighboring projects as examples, never as authority.

Templates demonstrate minimum shape. `challenges/json-parser/` demonstrates a complete project, but its subject-specific choices are not universal conventions.

## Definition of done

A project change is complete only when the requested scope is coherent across every affected artifact, existing identities and historical starters are preserved, no solution or generated artifact leaks into source, `pnpm check` passes, formatting checks pass for eligible files, and the diff has been reviewed for semantic—not merely syntactic—consistency.

Do not publish, change production state, or invent release dates unless the user explicitly requests that external action or lifecycle decision.
