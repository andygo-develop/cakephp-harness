/**
 * Test helpers: build throwaway CakePHP projects with a fixture manual corpus.
 *
 * Everything here is offline — no test may reach the network.
 */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { harnessPaths } from '../cli/cakephp/project.js';
import { ensureConfig, resetConfigCache } from '../generators/config-generator/config.js';
import { buildVersion } from '../cli/cakephp/version.js';
import { indexManuals } from '../rags/manuals/indexer.js';
import { ManualRepository } from '../rags/manuals/repository.js';

const createdDirs: string[] = [];

export async function makeTempDir(prefix = 'cakephp-harness-'): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  createdDirs.push(dir);
  return dir;
}

export async function cleanupTempDirs(): Promise<void> {
  await Promise.all(createdDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  resetConfigCache();
}

export interface MakeProjectOptions {
  /** Composer constraint, e.g. "^5.4". Omit to write no composer.json. */
  constraint?: string;
  /** Exact version for composer.lock, e.g. "5.4.2". */
  lockVersion?: string;
  /** Write a composer.json without cakephp/cakephp. */
  nonCakePhp?: boolean;
}

/** Creates a temporary project directory with a composer.json / composer.lock. */
export async function makeProject(options: MakeProjectOptions = {}): Promise<string> {
  const root = await makeTempDir();

  if (options.nonCakePhp) {
    await writeFile(
      path.join(root, 'composer.json'),
      JSON.stringify({ name: 'acme/plain', require: { 'symfony/console': '^7.0' } }, null, 2),
    );
    return root;
  }

  if (options.constraint) {
    await writeFile(
      path.join(root, 'composer.json'),
      JSON.stringify(
        { name: 'acme/blog', require: { php: '>=8.1', 'cakephp/cakephp': options.constraint } },
        null,
        2,
      ),
    );
  }

  if (options.lockVersion) {
    await writeFile(
      path.join(root, 'composer.lock'),
      JSON.stringify(
        { packages: [{ name: 'cakephp/cakephp', version: options.lockVersion }], 'packages-dev': [] },
        null,
        2,
      ),
    );
  }

  return root;
}

/** A small but realistic fixture corpus, keyed by path under the language dir. */
export const FIXTURE_DOCS: Record<string, string> = {
  'orm/query-builder.md': `---
title: "Query Builder"
description: "Build database queries in CakePHP."
---

# Query Builder

\`class\` Cake\\ORM\\Query\\SelectQuery\\**SelectQuery**

The ORM's query builder provides a fluent interface for creating queries.

## The SelectQuery Object

The easiest way to create a \`SelectQuery\` object is to use \`find()\` from a
\`Table\` object.

\`\`\`php
# This hash must not be treated as a heading
$articles = $this->fetchTable('Articles');
$query = $articles->find();
\`\`\`

## Selecting Rows

Use orderBy to sort results.

\`\`\`php
$query->orderBy(['created' => 'DESC']);
\`\`\`
`,
  'orm/table-objects.md': `---
title: "Table Objects"
---

# Table Objects

\`class\` Cake\\ORM\\**Table**

Table objects provide access to the collection of entities stored in a table.

## Basic Usage

Use patchEntity to merge request data into an entity.
`,
  'controllers/middleware.md': `---
title: "Middleware"
---

# Middleware

Middleware wraps every request.

## Using Middleware

Add middleware to the middleware queue in your Application class.

\`\`\`php
public function middleware(MiddlewareQueue $middlewareQueue): MiddlewareQueue
{
    return $middlewareQueue;
}
\`\`\`

## Creating Middleware

Implement MiddlewareInterface to build your own middleware.
`,
  'controllers.md': `---
title: "Controllers"
---

# Controllers

Controllers coordinate the request.

## Thin Controllers

Keep business logic out of controller actions.
`,
};

/** Writes a fixture corpus into `<harness>/manuals/cakephp-<line>/`. */
export async function writeFixtureManuals(
  root: string,
  docsLine: string,
  docs: Record<string, string> = FIXTURE_DOCS,
): Promise<string> {
  const paths = harnessPaths(root);
  const manualDir = paths.manualDir(docsLine);

  for (const [relative, content] of Object.entries(docs)) {
    const target = path.join(manualDir, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }

  await writeFile(
    paths.manualMetaFile(docsLine),
    JSON.stringify(
      {
        framework: 'cakephp',
        version: docsLine.replace('.x', '.0'),
        docsLine,
        lang: 'en',
        source: `https://github.com/cakephp/docs/tree/${docsLine}/docs/en`,
        branch: docsLine,
        commit: `fixture${docsLine}`,
        syncedAt: new Date().toISOString(),
        fileCount: Object.keys(docs).length,
      },
      null,
      2,
    ),
  );

  return manualDir;
}

export interface IndexedProject {
  root: string;
  docsLine: string;
}

/**
 * Full offline setup: project + config + fixture manuals + built index.
 * `versions` may list several lines to test version isolation.
 */
export async function makeIndexedProject(
  options: {
    constraint?: string;
    lockVersion?: string;
    versions?: string[];
    docs?: Record<string, string>;
  } = {},
): Promise<IndexedProject> {
  const constraint = options.constraint ?? '^5.4';
  const root = await makeProject({ constraint, lockVersion: options.lockVersion });

  const major = Number(/(\d+)/.exec(constraint)![1]);
  const minor = /\d+\.(\d+)/.exec(constraint)?.[1];
  const version = buildVersion(
    { major, minor: minor ? Number(minor) : undefined },
    'composer.json',
  );

  await ensureConfig(root, version);

  const paths = harnessPaths(root);
  const lines = options.versions ?? [version.docsLine];

  const repository = ManualRepository.open(paths.indexFile);
  try {
    for (const line of lines) {
      await writeFixtureManuals(root, line, options.docs);
      await indexManuals({
        repository,
        manualDir: paths.manualDir(line),
        docsLine: line,
        lang: 'en',
        commit: `fixture${line}`,
      });
    }
  } finally {
    repository.close();
  }

  return { root, docsLine: version.docsLine };
}
