# CLAUDE.md

Guidance for Claude Code and other AI agents working in this repository.

## Project Overview

`cakephp-harness` is a Node.js/TypeScript CLI package that installs a local AI
development harness for CakePHP projects. It provides version-aware CakePHP
manual sync, SQLite/FTS search, Claude Code skills/agents, and an MCP server.

This repository is the harness implementation itself, not a CakePHP
application.

## Runtime and Tooling

- Node.js: `>=22.13.0` is required because the project uses built-in
  `node:sqlite`.
- Package manager: npm, with `package-lock.json` committed.
- Module system: ESM (`"type": "module"`) with TypeScript `module:
  "node16"`.
- Tests: Vitest, fully offline by design.
- Linting: ESLint flat config with `typescript-eslint`.

## Common Commands

Run these from the repository root:

```bash
npm run build
npm run typecheck
npm run lint
npm test
```

Useful development commands:

```bash
npm run test:watch
npm run lint:fix
node ./bin/cakephp-harness.js --help
node ./bin/cakephp-harness.js doctor --help
```

`cakephp-harness doctor` is both the setup health check and the command
discovery entrypoint. Keep its command catalog current whenever adding,
removing, or renaming CLI commands.

## Repository Layout

- `bin/cakephp-harness.js` - executable CLI entrypoint.
- `src/cli/` - command registration and command implementations.
- `src/cakephp/` - CakePHP project/version detection.
- `src/config/` - harness configuration schema and loading.
- `src/manuals/` - CakePHP manual download, parsing, indexing, and search.
- `src/specs/` - optional project-spec discovery, parsing, indexing, and search.
- `src/mcp/` - MCP server, context, Claude Code registration, and tools.
- `src/skill/` and `src/agent/` - installation logic for generated Claude assets.
- `src/templates/` - bundled skill and agent template source files.
- `src/tests/` - Vitest test suite.
- `dist/` - generated build output. Do not edit by hand.

## Development Guidelines

- Prefer changing TypeScript sources in `src/`; regenerate `dist/` with
  `npm run build` when build artifacts need to be updated.
- Keep CLI commands idempotent. Existing commands are designed to be safe to run
  repeatedly.
- Keep tests offline. Network access in tests is a bug unless a test explicitly
  mocks the boundary.
- Preserve the separation between CakePHP manual search and project-spec search.
  They are separate corpora with separate indexes and MCP tools.
- Use structured parsing/indexing code for documentation and specs rather than
  ad hoc string manipulation when existing helpers apply.
- Follow the existing error style and include actionable recovery commands for
  user-facing failures where practical.
- Do not clobber local skill or agent edits during install/update flows unless
  the command contract explicitly allows it.

## Testing Expectations

For behavior changes, run the narrowest relevant Vitest tests first, then run
the full verification set when practical:

```bash
npm test
npm run typecheck
npm run lint
```

Add or update tests in `src/tests/` for changes that affect:

- CLI command behavior or output
- CakePHP version detection
- manual/spec parsing, indexing, or search ranking
- MCP tool inputs/outputs
- skill or agent installation/update behavior
- config defaults, validation, or migration behavior

## Release Notes

The npm release script only runs from a clean, up-to-date `main` branch and then
publishes with public access. Do not run `npm run release` unless explicitly
asked.
