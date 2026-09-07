# Shipcode project product standard

Use this reference when proposing, planning, or substantially reshaping a project.

## What belongs in Shipcode

A project should teach a durable technical mechanism by having the learner build a recognizable artifact from first principles. The artifact must support incremental, deterministic assessment through the process boundary available to Shipcode. Prefer systems whose essential behavior can be exercised without paid services, private credentials, uncontrolled infrastructure, or a single language's framework.

Reject or rescope ideas that are primarily setup tutorials, product integrations, trivia collections, thin wrappers around an existing solution, or too dependent on nondeterministic external state. A project may use a real protocol or format while keeping tests local and deterministic.

Before proposing a new identity, search the full catalog by slug, title, tags, summary, underlying mechanism, and final artifact. Prefer extending an existing project or defining a clearly different learner outcome over creating near-duplicates. Discovery of overlap is a decision point, not permission to rewrite the existing project.

## Project charter

Before authoring files, write a compact internal model containing:

- target learner and assumed skills;
- artifact and final observable behavior;
- core mechanisms the learner must implement;
- explicit non-goals and permitted standard-library help;
- input, output, error, and exit-status conventions;
- complexity, resource, portability, and safety limits;
- milestone progression and estimated effort;
- supported language tracks and any cross-language risks.

This model need not become a committed file, but every committed artifact must agree with it.

## Scope and difficulty

Difficulty measures reasoning and prerequisite depth, not merely code volume. Scope should fit the declared `estimatedHours` for the target learner, including reading, debugging, and tests—not only typing the happy path.

- Beginner: introduces terminology and decomposes mechanics into small steps; assumes general programming basics.
- Intermediate: combines several familiar primitives into a nontrivial system and expects independent debugging.
- Advanced: requires deeper systems reasoning, careful edge cases, or substantial algorithmic design.
- Expert: assumes specialized foundations and involves ambiguity, performance, correctness, or architecture tradeoffs that cannot be fully scaffolded.

If the final artifact is too large, reduce supported features before compressing many concepts into oversized stages. If a project becomes mostly boilerplate in some languages, reconsider whether those tracks provide equivalent learning value.

## Curriculum standard

Milestones are learner-visible capability boundaries. Stages are cumulative increments with one primary conceptual burden. Each stage should leave the program in a coherent state and make progress visible through examples or tests.

Sequence prerequisites before dependents. Introduce vocabulary near first use. Revisit earlier behavior in later tests where regressions are plausible. Reserve optional stages for genuinely separable enrichment; do not mark core contract work optional.

The project page promises the destination. Milestones summarize the route. Stage guides teach the next mechanism. Tests define observable acceptance. Starters establish the same starting line in every language.

## Universal contract

Define behavior without referring to a particular filename, function, class, package manager, or language type unless that detail is inherently part of the project. Prefer stdin, stdout, stderr, exit code, and portable files controlled by the runner.

Specify exact normalization, ordering, whitespace, encoding, error, and resource rules where tests depend on them. Leave implementation architecture open unless choosing it is not part of the learning goal. Examples and tests must not contradict one another or reveal hidden requirements.

## Learner trust

Never claim a feature is taught if no stage delivers it. Never test an unstated requirement. Never instruct use of a tool absent from the starter requirements. Never make one locale or language track easier through extra hints or preimplemented logic. Explain deliberate limitations rather than presenting a simplified model as universally true.
