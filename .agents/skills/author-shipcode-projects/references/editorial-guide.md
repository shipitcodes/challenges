# Editorial guide

Use this reference when drafting, reviewing, or translating learner-facing content.

## Voice and language

Repository documentation is English. Default product copy is neutral Mexican Spanish. Avoid region-heavy slang, unexplained anglicisms, inflated claims, and literal translations. Address the learner consistently in the second person. Prefer direct verbs: build, parse, inspect, test, compare.

For translations, preserve technical meaning, examples, constraints, and learner level—not the source sentence structure. Keep code tokens, protocol names, filenames, CLI commands, and identifiers unchanged.

Preserve intentional voice, humor, rhythm, and memorable localized titles when they remain accurate and appropriate. Locale parity concerns meaning and requirements, not matching title syntax or flattening every language into the same neutral tone. Prefer a focused correction over rewriting unaffected sentences.

## Project page

- The title names the artifact, ideally as something the learner builds.
- The summary states the core mechanism and outcome in one compact promise.
- The overview motivates the system and reveals the learning journey without duplicating the guide.
- `whatYouBuild` defines a tangible artifact and its important capabilities.
- `whatYouLearn` uses observable, project-specific competencies rather than generic benefits.
- `whyItMatters` connects the mechanism to debugging, production systems, or later topics.
- Prerequisites state required abilities honestly and distinguish helpful background from true requirements.

Align difficulty, hours, prerequisites, and guide depth. A beginner project introduces vocabulary before relying on it; an advanced project may assume fundamentals but should still explain project-specific mechanisms.

## Curriculum shape

Build a dependency-ordered path. Each practical stage should add one coherent behavior while retaining previous behaviors. Introduce concepts shortly before they are needed. Use a reading stage only when an up-front mental model materially prevents confusion; reading stages have zero tests and must clearly explain how to continue.

A strong stage guide usually gives the learner:

1. context and the capability being added;
2. the relevant technical model or rules;
3. a concrete observable contract with examples;
4. edge cases and common failure modes;
5. implementation direction without prescribing a full solution;
6. acceptance criteria that correspond to the test contract.

Headings should describe the topic, not repeat boilerplate. Code snippets may illustrate data shape, I/O, or one local technique, but must not assemble into the complete answer.

## Cross-file consistency review

Before finishing, verify:

- landing-page promises are actually delivered by later stages;
- milestone descriptions match their assigned stages;
- each stage summary, guide, test labels, and tests describe the same behavior;
- terminology and I/O conventions remain stable across locales and stages;
- later stages do not invalidate earlier contracts without saying so;
- no locale contains materially different requirements.

Distinguish an objective contradiction from an unbounded claim or editorial preference. When a `soon` project has no stages/tests to resolve a broad claim, report the claim as a scope risk; do not silently narrow the promised product. When two copy files disagree and no more authoritative artifact resolves them, flag the ambiguity instead of choosing whichever wording is narrower.
