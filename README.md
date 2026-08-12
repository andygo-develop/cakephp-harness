# @andygo.dev/cakephp-harness

A local AI development harness for CakePHP projects.

It gives AI coding agents **version-aware, local, authoritative CakePHP
knowledge**, while keeping *how to write CakePHP code* separate from *what the
framework actually does*:

- **Skill** — development conventions, architecture and testing practice
- **Agents** — `cakephp-expert`, `cakephp-code-reviewer`, `cakephp-test-writer`
  and `cakephp-planner`
  subagents that verify APIs against the docs instead of recalling them
- **Manuals + MCP** — the official CakePHP documentation for *your* version
- **Project specs** *(optional)* — your own docs and specs, in a separate corpus
- **Config** — how this specific project should be developed

The problem it solves: an agent confidently inventing a CakePHP API, or
answering a CakePHP 5.4 question from CakePHP 3.x memory.

```
Developer
    │  npx @andygo.dev/cakephp-harness setup
    ▼
CakePHP Harness ── detects version ── installs Skill ── syncs manuals ── indexes ── serves MCP
                                                                                      │
                                                                                      ▼
                                                                                Claude Code
```

## Requirements

- Node.js **>= 22.13** (uses the built-in `node:sqlite`)
- A CakePHP project with a `composer.json` requiring `cakephp/cakephp`

No native modules, no compilation, no database server.

## Quick start

```bash
cd my-cakephp-project
npx @andygo.dev/cakephp-harness setup
```

Or install the CLI once and run the binary:

```bash
npm install -g @andygo.dev/cakephp-harness
cd my-cakephp-project
cakephp-harness setup
```

That detects your CakePHP version, installs the Skill, downloads and indexes the
matching manuals, and offers to register the MCP server with Claude Code.

Then:

```bash
cakephp-harness manuals search "middleware queue"
```

```
1. Middleware › Creating Middleware
   Section: Controllers
   Version: 5.x (project: 5.4)
   URL: https://book.cakephp.org/5/en/controllers/middleware.html#creating-middleware
   Id:  5.x:en:controllers/middleware.md#creating-middleware

   …MiddlewareQueue { // Add your simple middleware onto the queue …
```

## Checking your setup

```bash
cakephp-harness doctor
```

```
✓ CakePHP project detected
✓ CakePHP version: 5.4
✓ Manuals synchronized
✓ Documentation index available
✓ CakePHP Skill installed
✓ MCP server available
✓ search_cakephp_manual available
✓ get_cakephp_manual available
✓ search_cakephp_api available

Available commands:
  cakephp-harness setup                       Run the full idempotent setup flow
  cakephp-harness doctor                      Check setup health and list available commands
  cakephp-harness init                        Detect the project and create .cakephp-harness/
  cakephp-harness manuals sync                Download the official CakePHP manuals
  cakephp-harness manuals index               Build the manual search index
  cakephp-harness manuals update              Sync manuals and update the index
  cakephp-harness manuals search <query>      Search the CakePHP manuals
  cakephp-harness manuals status              Show synchronized and indexed manual status
  cakephp-harness manuals versions            List documentation lines and local status
  cakephp-harness specs index                 Index this project's own specs
  cakephp-harness specs search <query>        Search this project's own specs
  cakephp-harness specs status                Show project spec search status
  cakephp-harness skill install               Install the CakePHP Skill
  cakephp-harness skill update                Update the CakePHP Skill
  cakephp-harness agent install               Install the CakePHP agents
  cakephp-harness agent update                Update the CakePHP agents
  cakephp-harness mcp start                   Run the MCP server on stdio
  cakephp-harness mcp status                  Show MCP registration and readiness
```

The MCP checks are not assertions — `doctor` stands the server up over an
in-memory transport, lists its tools and calls them, so a tool that is
registered but broken (stale index, version drift) is reported as broken.
Failures print the command that fixes them, and the exit code is non-zero,
which makes it usable as a CI gate. `doctor` also prints the complete command
catalog so it doubles as command discovery. `--json` emits the full report,
including the command catalog.

## Commands

| Command | What it does |
|---|---|
| `setup` | Everything below, in one idempotent command |
| `doctor` | Check setup health and list available commands (`--json`) |
| `init` | Detect the project and create `.cakephp-harness/` (no downloads) |
| `manuals sync` | Download the official manuals for your version |
| `manuals index` | Build the SQLite/FTS5 search index |
| `manuals update` | Sync, then incrementally reindex — the everyday command |
| `manuals search <query>` | Search the manuals (`--limit`, `--full`, `--version`) |
| `manuals status` | What is synced and indexed (`--json`) |
| `manuals versions` | Documentation lines and their local status |
| `specs index` | Index this project's own specs (opt-in; enables spec search) |
| `specs search <query>` | Search this project's own specs (`--limit`, `--full`) |
| `specs status` | Whether project spec search is enabled and current (`--json`) |
| `skill install` / `skill update` | Install or refresh the CakePHP Skill |
| `agent install` / `agent update` | Install or refresh the CakePHP agents |
| `mcp start` | Run the MCP server on stdio (Claude Code launches this) |
| `mcp status` | Registration and documentation readiness (`--json`) |

Add `--verbose` to any command for diagnostics and stack traces.

Every command is safe to run repeatedly. `manuals update` detects that nothing
changed and does no work; `skill install` will not clobber your local edits.

## What gets created

```
.cakephp-harness/
├── config.json                       project configuration
├── manuals/cakephp-5.x/              synced Markdown + .meta.json
├── index/docs.sqlite                 FTS5 search index (framework manual)
├── index/specs.sqlite                FTS5 search index (project specs, optional)
└── cache/                            download cache

.claude/skills/cakephp/               the Skill (SKILL.md + references/)
.claude/agents/cakephp-expert.md          implementation agent
.claude/agents/cakephp-code-reviewer.md   review agent (read-only)
.claude/agents/cakephp-test-writer.md     test-writing agent
.claude/agents/cakephp-planner.md         planning agent (read-only)
.mcp.json                             MCP registration (only if you approve it)
```

The npm package contains the tooling. Documentation is downloaded locally by
`manuals sync`, never bundled.

Package name:
[`@andygo.dev/cakephp-harness`](https://www.npmjs.com/package/@andygo.dev/cakephp-harness).
The installed CLI binary is still `cakephp-harness`.

## MCP tools

Once registered, Claude Code gains these tools:

| Tool | Purpose |
|---|---|
| `search_cakephp_manual` | Ranked search; returns compact excerpts + `documentId` |
| `get_cakephp_manual` | Full document text for a `documentId` |
| `search_cakephp_api` | Look up a class or method |
| `search_project_specs` | Search this project's own specs (optional, see below) |
| `get_project_spec` | Full text of one of this project's spec documents |

Results are deliberately small — title, section, version, URL, excerpt,
`documentId` — so a search never floods the context window. The agent fetches
full documents only when it needs them.

## Project specs (optional)

Beyond the framework manual, the harness can index **your project's own** specs,
design notes and ADRs — the knowledge that explains how *this* application is
meant to behave.

It is opt-in. Nothing scans your repository until you run:

```bash
cakephp-harness specs index
cakephp-harness specs search "invoice numbering"
```

```
1. Billing Rules › Invoice Numbering
   Section: docs
   File: docs/billing.md#invoice-numbering
   Id:   spec:docs/billing.md#invoice-numbering

   Invoice numbers use the prefix ACME- followed by a zero-padded sequence…
```

Which files count is configurable:

```json
"specs": {
  "enabled": true,
  "include": ["docs/**/*.md", "specs/**/*.md", "*.md"],
  "exclude": ["vendor/**", "node_modules/**", ".cakephp-harness/**", ".claude/**"]
}
```

Discovery prunes excluded directories rather than walking them, skips symlinks
so it cannot escape the project, and indexes incrementally by content hash like
the manual does.

**The two corpora never mix.** Project specs live in their own SQLite database
(`index/specs.sqlite`) with their own tools, so a project design note cannot be
returned by `search_cakephp_manual` — that separation is structural, not a
filter that could be got wrong. The tool descriptions and the server
instructions both state which corpus is which, so an agent does not present
your internal ADR as CakePHP framework behaviour.

## The CakePHP agents

`setup` installs four Claude Code subagents into `.claude/agents/`:

| Agent | Role | Tools |
|---|---|---|
| `cakephp-expert` | Implements and refactors CakePHP code | full (reads, edits, runs) |
| `cakephp-code-reviewer` | Reviews CakePHP code for defects | **read-only** + MCP lookups |
| `cakephp-test-writer` | Writes and repairs tests | read/write + Bash + MCP lookups |
| `cakephp-planner` | Plans features, refactors and migrations before implementation | **read-only** + MCP lookups |

```
> use the cakephp-expert agent to add soft deletes to the Articles table
> use the cakephp-planner agent to plan the billing refactor
> use the cakephp-code-reviewer agent on my changes
> use the cakephp-test-writer agent to cover ArticlesTable
```

All four share one defining rule: **verify framework APIs against the
documentation before asserting them**. For the expert that means searching
before writing; for the planner it means grounding implementation steps in this
project's actual CakePHP version; for the reviewer it means confirming an API
really is wrong before flagging it — a review that confidently flags correct
code is worse than no review; for the test writer it means checking that an
assertion actually exists in this version before relying on it.

The **reviewer** is restricted to `Read, Grep, Glob, Bash` plus the three MCP
tools, so it cannot rewrite the code it is reviewing. It reports findings as
Critical / Warning / Suggestion with `file:line` and a concrete fix, covering
CakePHP-specific defects: mass assignment via `$_accessible`, interpolated SQL
conditions, N+1 from missing `contain()`, uniqueness checks misplaced in
validation instead of `buildRules()`, unchecked `save()` returns, fat
controllers, and missing CSRF tokens in integration tests.

The **test writer** carries two hard rules that tool permissions cannot express:
it never edits production code to make a test pass (a failing test it wrote is a
bug found, and it reports it instead), and it never claims a suite passes
without actually running it. It knows the CakePHP 5 testing surface —
`IntegrationTestTrait`, typed `protected array $fixtures`, `enableCsrfToken()`,
`getTableLocator()` — and is told to cover failure paths, not just happy paths.

Tool names are namespaced by your MCP server name
(`mcp__cakephp-docs__search_cakephp_manual`), so all four agents are rendered
with the `mcp.serverName` from your config at install time — rename the server
and `agent update` rewires them.

Unlike the Skill, which Claude loads as ambient guidance, agents run in a
separate context with their own tool budget. Use the Skill for everyday CakePHP
work; reach for an agent on larger, self-contained tasks.

### Manual registration

`setup` asks before touching `.mcp.json`. To do it yourself:

```json
{
  "mcpServers": {
    "cakephp-docs": {
      "command": "npx",
      "args": ["-y", "@andygo.dev/cakephp-harness", "mcp", "start"]
    }
  }
}
```

Existing servers in the file are never modified.

## Version safety

This is the point of the tool, so it is strict.

```
Claude → MCP → project config → CakePHP version → version-specific index → search
```

CakePHP publishes documentation per **major line** — there is no `5.4` branch;
the `5.x` branch *is* the documentation for 5.4. So the harness records your
project version (`5.4`) and maps it to a corpus (`5.x`), and **never crosses a
major-version boundary**.

If the right documentation is not available, you get an error, not a guess:

```
✖ CakePHP 4.5 documentation has not been synchronized (corpus: cakephp-4.x, language: en).

Run:

  cakephp-harness manuals sync
  cakephp-harness manuals index

Indexed documentation for other versions is present but will not be used:
  cakephp-5.x (en, 1066 documents)
```

Version detection prefers `composer.lock` (exact, `5.4.2`) and falls back to the
`composer.json` constraint (`^5.4`).

## How it works

**Sync** asks GitHub for the head commit of the `cakephp/docs` branch for your
major line. If it matches what you have, nothing is downloaded. Otherwise it
pulls the branch tarball once and extracts only `docs/<lang>/**/*.md`.

**Indexing** splits each page into one document per `##` section — a section is
the unit a developer actually wants back, and whole pages rank badly and blow up
context. Each chunk is content-hashed, so re-indexing only touches what changed.

**Search** is BM25 via SQLite FTS5, with title and heading weighted above body
text. Queries are tokenised and re-quoted before they reach FTS5, so
`Cake\ORM\Table`, `find()` and `$this->Articles` work rather than throwing
syntax errors. The search widens in stages: all terms → any term → prefix.

**Storage** is behind a repository interface so another backend can be added
later. Hybrid search (BM25 + embeddings + reranking) is deliberately *not*
implemented until there is evidence it is needed.

## Security

Downloaded documentation is untrusted input:

- extracted entries must be regular Markdown files under `docs/<lang>/`
- absolute paths, `..` segments, symlinks and hardlinks are rejected
- every destination is verified to resolve inside the manuals directory
- content is only ever stored and displayed — never executed, never
  interpolated into a shell command, never able to influence control flow

## Programmatic use

```ts
import { detectCakePhpVersion, openCorpus, searchManuals } from '@andygo.dev/cakephp-harness';
```

The version model, config, sync, index, search, MCP server and Skill installer
are all exported.

## Development

```bash
npm install
npm run build
npm test          # 264 tests, fully offline
npm run typecheck
```

## License

MIT
