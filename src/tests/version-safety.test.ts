/**
 * The core guarantee: a project is served documentation for its own CakePHP
 * major version, or an explicit error — never another version's docs.
 */
import { rm } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import { harnessPaths } from '../cli/cakephp/project.js';
import { loadContext } from '../cli/context.js';
import { requireConfig, resetConfigCache } from '../generators/config-generator/config.js';
import { openCorpus } from '../rags/manuals/corpus.js';
import { createMcpContext } from '../mcp/context.js';
import { runSearchTool } from '../mcp/tools/search-manual.js';
import { cleanupTempDirs, makeIndexedProject } from './helpers.js';

afterEach(cleanupTempDirs);

async function open(root: string, versionOverride?: string) {
  const config = await requireConfig(root);
  return openCorpus({ root, config, versionOverride });
}

describe('corpus resolution', () => {
  it('opens the corpus matching the project version', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const corpus = await open(root);

    try {
      expect(corpus.docsLine).toBe('5.x');
      expect(corpus.projectVersion).toBe('5.4');
      expect(corpus.documentCount).toBeGreaterThan(0);
    } finally {
      corpus.close();
    }
  });

  it('errors when the index file does not exist at all', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await rm(harnessPaths(root).indexFile, { force: true });

    await expect(open(root)).rejects.toMatchObject({
      message: expect.stringContaining('index is missing'),
      hint: expect.stringContaining('cakephp-harness manuals update'),
    });
  });

  it('refuses to fall back to another major version', async () => {
    // The project is on 4.5, but only 5.x documentation has been indexed.
    const { root } = await makeIndexedProject({ constraint: '^4.5', versions: ['5.x'] });

    await expect(open(root)).rejects.toMatchObject({
      message: expect.stringContaining('CakePHP 4.5 documentation has not been synchronized'),
    });
  });

  it('names the other indexed versions but states they will not be used', async () => {
    const { root } = await makeIndexedProject({ constraint: '^4.5', versions: ['5.x'] });

    await expect(open(root)).rejects.toMatchObject({
      hint: expect.stringContaining('will not be used'),
    });
    await expect(open(root)).rejects.toMatchObject({
      hint: expect.stringContaining('cakephp-5.x'),
    });
  });

  it('tells the user exactly which commands to run', async () => {
    const { root } = await makeIndexedProject({ constraint: '^4.5', versions: ['5.x'] });

    await expect(open(root)).rejects.toMatchObject({
      hint: expect.stringContaining('cakephp-harness manuals sync'),
    });
  });

  it('honours an explicit --version override when that corpus is indexed', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4', versions: ['5.x', '4.x'] });
    const corpus = await open(root, '4.x');

    try {
      expect(corpus.docsLine).toBe('4.x');
    } finally {
      corpus.close();
    }
  });

  it('still refuses an explicit override for a version that is not indexed', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4', versions: ['5.x'] });

    await expect(open(root, '3.x')).rejects.toThrow(/has not been synchronized/);
  });

  it('rejects a nonsensical version override', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await expect(open(root, 'banana')).rejects.toThrow(/Could not understand CakePHP version/);
  });

  it('rejects a version with no published documentation line', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await expect(open(root, '99')).rejects.toThrow(/No CakePHP documentation is published/);
  });
});

/**
 * Regression: the stored config caches a detected version, so it goes stale as
 * soon as someone bumps cakephp/cakephp. Before this was fixed, a project
 * upgraded from 5.4 to 6.0 kept being served 5.x documentation, labelled as
 * though it were correct.
 */
describe('config drift after a CakePHP upgrade', () => {
  /** Rewrites composer.json to a new constraint, leaving the config stale. */
  async function upgradeProject(root: string, constraint: string): Promise<void> {
    const { writeFile, rm } = await import('node:fs/promises');
    const { join } = await import('node:path');
    await writeFile(
      join(root, 'composer.json'),
      JSON.stringify({ name: 'acme/blog', require: { 'cakephp/cakephp': constraint } }, null, 2),
    );
    await rm(join(root, 'composer.lock'), { force: true });
    resetConfigCache();
  }

  it('refuses to serve the old corpus after a major upgrade', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^6.0');

    await expect(loadContext(root)).rejects.toMatchObject({
      message: expect.stringContaining('This project is now CakePHP 6.0'),
      hint: expect.stringContaining('Refusing to use CakePHP 5.x documentation'),
    });
  });

  it('tells the user to re-run setup', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^6.0');

    await expect(loadContext(root)).rejects.toMatchObject({
      hint: expect.stringContaining('cakephp-harness setup'),
    });
  });

  it('blocks the MCP tools too, rather than answering from the old corpus', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^6.0');

    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('This project is now CakePHP 6.0');
    expect(result.content[0]!.text).not.toContain('book.cakephp.org');
  });

  it('also blocks a downgrade to an older major', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^4.5');

    await expect(loadContext(root)).rejects.toThrow(/now CakePHP 4.5/);
  });

  it('accepts a minor upgrade and refreshes the recorded version', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^5.5');

    const context = await loadContext(root);
    expect(context.config.cakephp.version).toBe('5.5');
    expect(context.config.cakephp.docsLine).toBe('5.x');

    // The refreshed version is persisted, not just returned.
    resetConfigCache();
    expect((await requireConfig(root)).cakephp.version).toBe('5.5');
  });

  it('lets a minor upgrade keep searching normally', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await upgradeProject(root, '^5.5');

    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ version: '5.x', projectVersion: '5.5' });
  });
});
