# Template design

Use this reference when writing or reviewing files under a starter's `template/` directory.

## Required outcome

The generated project should be understandable and runnable immediately after prerequisites are present. It should establish the process boundary and leave the learning work undone.

At minimum:

- `shipcode.yml` identifies the challenge and provides a run command;
- the entry point reads the challenge's required input and writes through the expected streams;
- unfinished behavior fails clearly rather than accidentally passing;
- the README names the task, entry point, prerequisites, local verification command, `shipcode test`, and `shipcode submit`;
- configuration is minimal and language-idiomatic;
- JSON files such as `package.json` and `tsconfig.json` are indented, with one field per line and a trailing newline. Do not commit a minified single-line document. Active starters are rejected when a JSON file in `template/` is a single line; retired versions stay untouched.

Use the newest active starter for the same language as a convention reference, but adapt it to the target challenge contract. Do not blindly copy old dependency versions or commands.

## Keep the solution boundary intact

Scaffolding may include process setup, imports, empty types/interfaces, a function signature, and centralized error handling. It must not include parsing rules, algorithms, hidden constants, expected outputs, or a sequence of TODOs that effectively reveals the solution.

Avoid framework or library dependencies unless they are essential to teach or run the intended project. Prefer standard libraries. Do not commit installed packages, caches, compiled binaries, coverage output, lockfiles created incidentally, IDE state, or OS metadata.

## Runtime behavior

Run from the template root in a clean environment. Use stdin/stdout/stderr exactly as the challenge guides and tests define. Keep diagnostic text on stderr and successful machine-readable output on stdout. Ensure paths and commands work on every declared OS/architecture.

If the language needs a compile step, decide explicitly whether `shipcode.yml` performs it or invokes a checked-in wrapper. Declare all required executables. Shell wrappers should fail on command errors and avoid platform-specific extensions not covered by the manifest.

## Verification checklist

- copy the new template to a clean temporary directory and substitute representative values for every placeholder without editing the committed template;
- run the exact configured command from that rendered temporary root with a tiny input and confirm the scaffold fails/succeeds in the intentionally unfinished way;
- run available typecheck, compile, or syntax checks;
- confirm no complete challenge behavior is present;
- confirm README commands match actual files and manifest prerequisites;
- run `pnpm check` from the repository root.

Report each native check as verified, blocked by a missing declared runtime, blocked by sandbox/tooling, or not applicable. A sandbox cache failure is not evidence that a starter is broken. Do not version a starter solely from a runtime hypothesis: reproduce the failure in a clean environment first.

For a declared runtime range, test the lower bound and the repository/CI runtime when feasible. If the lower bound is unavailable, label it unverified rather than narrowing the range automatically. Requirements should name tools genuinely needed to generate, run, or follow the documented starter workflow; distinguish runtime commands from optional developer conveniences.
