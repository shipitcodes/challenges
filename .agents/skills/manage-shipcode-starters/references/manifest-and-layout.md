# Starter layout and manifest

Use this reference for every starter operation. The executable source of truth is `scripts/schema.mjs`, `scripts/starters.mjs`, and `scripts/starter-package.mjs`; re-read those files if behavior may have changed.

## Canonical layout

```text
starters/<challenge-slug>/<track-slug>/<version>/
├── starter.json
└── template/
    ├── shipcode.yml
    ├── README.md
    └── <minimal language-specific source/config files>
```

Versions are positive integers. The manifest `challengeSlug` must name a real project. `trackSlug` must occur in that project's `languages`, except for `custom`. The conventional manifest slug is `<challenge-slug>-<track-slug>`.

## Manifest fields

- `version`: positive integer matching the directory.
- `status`: `active` or `retired`.
- `formatVersion`: currently exactly `1`.
- `minCliVersion`: semantic version such as `0.1.0`.
- `platforms`: one or more entries using `linux` or `macos`, each with one or more of `x64` and `arm64`.
- `requirements`: executable checks with `kind: "executable"`, a command name, and optional `versionRange`.
- `variables`: zero or more of `project_name`, `challenge_slug`, `track_slug`, and `content_locale`.
- `renderPaths`: relative portable paths to template files that the CLI renders as text.

Objects are strict: do not invent fields. Declare actual runtime/toolchain commands, not packages that are only nice to have. Platform support should reflect what the template genuinely runs on.

## Rendering

Supported placeholders use `{{variable_name}}`. A placeholder is valid only if its variable appears in `variables` and its file appears in `renderPaths`. Every `renderPaths` entry must exist.

Quote rendered YAML values when substituted text might be interpreted as YAML syntax. In JSON files, keep placeholders inside valid JSON strings. Avoid placeholders in binary files. Do not list unrendered source files in `renderPaths`.

## Artifact constraints

The template must be non-empty and contain no symlinks or special filesystem entries. Limits are 200 files, 1 MiB per file, and 10 MiB uncompressed total. `.shipcode/context.json` is forbidden. Packaging is deterministic: sorted files, portable paths, gzip, and no mtimes; any template byte change produces a new artifact digest.
