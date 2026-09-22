# Changelog

Notable repository-tooling and content-contract changes are documented here.
Individual editorial corrections remain visible in Git history.

## Unreleased

### Added

- Open-source community health and contribution documentation.
- Generated JSON Schemas and editor associations.
- Automated tooling tests and native starter smoke checks.
- Safe challenge creation and starter versioning commands.

### Changed

- Code/tooling is licensed under Apache-2.0 and educational content under
  CC BY-SA 4.0.
- Validation enforces per-milestone stage counts, canonical starter paths,
  manifest identity, version alignment, and complete placeholder rendering.
- Publication packages all starters locally before its first external write and
  applies bounded network timeouts.
- Publication synchronizes starter artifacts only for startable projects, while
  continuing to validate and package the complete local starter history.
- Stage contracts support explicit revisions, and readiness blockers keep
  incomplete projects out of executable catalog exports.
