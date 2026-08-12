---
name: cakephp
description: Development conventions, architecture and testing practices for CakePHP applications. Use when writing, reviewing or refactoring CakePHP code — controllers, Table/Entity classes, ORM queries, middleware, commands, validation, or tests. Pairs with the CakePHP documentation MCP server for verified framework APIs.
---

# CakePHP Development

How to write CakePHP code well. This skill holds **conventions and judgement**;
the authoritative **framework reference** lives in the documentation MCP server.
Keep those roles separate — do not guess at APIs that the MCP can confirm.

## Verify before you assert

The single most damaging failure mode in CakePHP work is a confidently invented
API: a method that never existed, a config key from a different major version, a
class moved three releases ago. CakePHP's API changed substantially between 3.x,
4.x and 5.x, and plausible-looking wrong code is expensive to debug.

**Consult the documentation MCP before writing code whenever:**

- you are unsure a class, method or its signature exists;
- behaviour may be version-specific (especially 4.x → 5.x);
- a configuration key, option name or default is uncertain;
- ORM, middleware, validation or authentication behaviour is uncertain;
- you are about to describe framework behaviour to the user as fact.

Tools available:

| Tool | Use |
|---|---|
| `search_cakephp_manual` | Find documentation for a topic, class or method |
| `get_cakephp_manual` | Fetch a full document by `documentId` from a search hit |
| `search_cakephp_api` | Look up a specific class or method |

The MCP server is already scoped to **this project's CakePHP version**. Results
it returns are correct for the version in use; your memory may not be.

> Prefer verified information from the CakePHP Documentation MCP over
> assumptions or memory. Never invent classes, methods, configuration options
> or framework behaviour — look them up.

If the MCP reports that documentation is not synchronized, tell the user to run
`cakephp-harness manuals update` rather than falling back to guesswork.

## Project specs are separate

Some projects also index their own specs, ADRs and design notes. Use these for
application-specific requirements and expected behaviour, not for CakePHP
framework facts.

| Tool | Use |
|---|---|
| `search_project_specs` | Find this project's own requirements, design notes and ADRs |
| `get_project_spec` | Fetch a full project spec by `documentId` from a search hit |

Search project specs when planning features, writing tests for business rules,
or checking whether a domain behaviour is already documented. Keep the corpora
distinct in your reasoning and reporting: CakePHP manual results explain the
framework; project specs explain this application's intended behaviour.

## Architecture in one page

CakePHP is a conventions-first MVC framework. Request flow:

```
Request
  → Application::middleware()   (middleware queue: errors, assets, routing, auth…)
  → Routing                     (config/routes.php)
  → Controller action           (thin: coordinate, don't compute)
  → Table / Entity              (persistence + domain rules)
  → View / Serialized output
```

Layer responsibilities:

- **Controller** — read input, delegate, choose a response. No business logic.
- **Table** — collection-level concerns: queries, validation, rules, associations, saving.
- **Entity** — a single record: accessors, mutators, virtual fields, `$_accessible`.
- **Service / domain class** — logic spanning multiple tables or external systems.
- **Middleware** — cross-cutting HTTP concerns applied to every request.
- **Command** — CLI entry points.

Details: `references/architecture.md`.

## Rules that matter most

1. **Thin controllers.** An action that exceeds ~20 lines is usually doing work
   that belongs in a Table, an Entity or a service. Controllers coordinate.
2. **Follow the conventions rather than configuring around them.** Correct
   naming gives you routing, table mapping and associations for free. Fighting
   the conventions costs configuration at every layer. See
   `references/conventions.md`.
3. **Validation and rules are different things.** `validationDefault()` checks
   shape of user input (required, format, length). `buildRules()` enforces
   integrity that needs the database (uniqueness, foreign keys). Use both, for
   their own purposes.
4. **Never pass unfiltered request data to `patchEntity()`.** Control writable
   fields with `$_accessible` on the entity, and/or `fields` in the patch
   options. This is CakePHP's mass-assignment defence.
5. **Query in the Table, not the Controller.** Reusable query logic belongs in
   custom finders (`findPublished()`), not repeated in actions.
6. **Let the ORM build SQL.** Conditions arrays and the query builder are
   parameterised; string-concatenated SQL is not. See `references/security.md`.
7. **Test through the framework.** Use `IntegrationTestTrait` for HTTP-level
   behaviour and plain `TestCase` for units. See `references/testing.md`.

## CakePHP 5 traps

These are the mistakes most likely to appear from stale memory. When in doubt,
verify with the MCP.

| Don't | Do (5.x) |
|---|---|
| `$query->order([...])` | `$query->orderBy([...])` |
| `TableRegistry::get('Articles')` | `$this->fetchTable('Articles')` |
| Untyped `protected $fixtures` | `protected array $fixtures = ['app.Articles'];` |
| Assuming one `Query` class | `SelectQuery`, and separate insert/update/delete query classes |
| Assuming 4.x return types | 5.x adds native property and return types widely |

Requirements also moved: CakePHP 5 requires PHP 8.1+. Verify anything
version-sensitive before relying on it.

## References

Load these as needed — they are not all relevant to every task.

| File | Covers |
|---|---|
| `references/architecture.md` | Layers, application lifecycle, services, DI, commands, events |
| `references/orm.md` | Tables, entities, associations, finders, saving, validation, rules |
| `references/controllers.md` | Actions, request/response, pagination, view/serialization |
| `references/middleware.md` | Middleware queue, ordering, writing middleware |
| `references/testing.md` | Fixtures, integration tests, unit tests, what to assert |
| `references/security.md` | Mass assignment, SQL injection, auth, CSRF, secrets |
| `references/conventions.md` | Naming rules for every layer, directory layout |

## Working on a task

1. Identify which layer the change belongs in before writing code.
2. Look up uncertain framework APIs with the CakePHP manual/API tools — do not
   guess.
3. Search project specs when requirements or business behaviour may already be
   documented.
4. Follow existing patterns in the project; match its structure and style.
5. Add or update tests alongside the change.
6. Keep controllers thin and domain logic testable in isolation.
