# CLAUDE.md

Guidance for Claude Code and other AI agents working in this repository.

## Project Overview

`cakephp-harness` is a Node.js/TypeScript CLI package that installs a local AI
development harness for CakePHP projects. It provides version-aware CakePHP
manual sync, SQLite/FTS search, per-coding-agent guidance and roles, and an MCP
server.

Supported coding agents ("targets"): Claude Code, Cursor, OpenAI Codex CLI,
Gemini CLI and OpenCode.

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
- `src/cli/cakephp/` - CakePHP project/version detection.
- `src/generators/config-generator/` - harness configuration schema and loading.
- `src/rags/manuals/` - CakePHP manual download, parsing, indexing, and search.
- `src/rags/specs/` - optional project-spec discovery, parsing, indexing, and search.
- `src/mcp/` - the MCP protocol server itself: server, context, and tools. Not
  where per-agent files get written — see `src/generators/`.
- `src/generators/` - everything that writes files into a developer's project:
  - `targets/` - the registry of coding agents, and the writers for guidance,
    roles and MCP registration in each agent's own dialect.
  - `skill/` and `agent/` - installation logic for the Claude Code Skill and
    subagents, used by the `claude-code` target.
  - `template-installer.ts` - the shared, idempotent, edit-preserving template
    engine every generator is built on.
  - `mcp-entry.ts` - the one description of the `npx … mcp start` launch
    command, shared by every target's MCP registration.
  - `claude-code-mcp.ts` - the named Claude Code entry point for MCP
    registration (thin wrapper over `targets/mcp.ts`).
- `src/generators/templates/` - bundled skill and agent template source files. These are
  the single source of guidance; every generator renders from them.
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
- Adding a coding agent means adding a `TargetDefinition` in
  `src/generators/targets/registry.ts` and teaching the three writers about its
  dialect — never a second copy of the guidance. Content lives only in
  `src/generators/templates/`.
- Files in a project's own directories (`.cursor/`, `AGENTS.md`, `opencode.json`)
  belong to the developer. Merge into them, never rewrite them wholesale, and
  keep harness bookkeeping in `.cakephp-harness/targets/`.
- A restriction expressed for one agent (the reviewer cannot write) must be
  translated for the others, or reported as unsupported — never silently
  dropped because the syntax differs.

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
- skill, agent or target installation/update behavior
- per-target file layout, rendering, or MCP registration dialects
- config defaults, validation, or migration behavior

## Release Notes

The npm release script only runs from a clean, up-to-date `main` branch and then
publishes with public access. Do not run `npm run release` unless explicitly
asked.
