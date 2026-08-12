import { readFile, writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import { harnessPaths } from '../cli/cakephp/project.js';
import { buildVersion } from '../cli/cakephp/version.js';
import { ensureConfig, loadConfig, requireConfig, resetConfigCache, updateConfig } from '../generators/config-generator/config.js';
import { CURRENT_CONFIG_VERSION } from '../generators/config-generator/schema.js';
import { cleanupTempDirs, makeProject } from './helpers.js';

const v54 = buildVersion({ major: 5, minor: 4 }, 'composer.lock', '5.4.2');

afterEach(cleanupTempDirs);

describe('configuration', () => {
  it('creates a config with the expected shape', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const { config, created } = await ensureConfig(root, v54);

    expect(created).toBe(true);
    expect(config).toMatchObject({
      configVersion: CURRENT_CONFIG_VERSION,
      cakephp: { version: '5.4', exactVersion: '5.4.2', docsLine: '5.x' },
      manuals: { source: 'official', language: 'en' },
      index: { engine: 'sqlite', searchStrategy: 'bm25' },
      mcp: { transport: 'stdio' },
    });
  });

  it('is idempotent — a second ensure creates nothing', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);
    resetConfigCache();

    const second = await ensureConfig(root, v54);
    expect(second.created).toBe(false);
    expect(second.versionChanged).toBe(false);
  });

  it('updates the stored version when the project upgrades', async () => {
    const root = await makeProject({ constraint: '^4.5' });
    await ensureConfig(root, buildVersion({ major: 4, minor: 5 }, 'composer.json'));
    resetConfigCache();

    const upgraded = await ensureConfig(root, v54);
    expect(upgraded.versionChanged).toBe(true);
    expect(upgraded.config.cakephp).toMatchObject({ version: '5.4', docsLine: '5.x' });
  });

  it('preserves user edits to unrelated fields across a version change', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);
    await updateConfig(root, (config) => ({
      ...config,
      mcp: { ...config.mcp, serverName: 'my-cakephp-docs' },
    }));
    resetConfigCache();

    const { config } = await ensureConfig(root, buildVersion({ major: 5, minor: 5 }, 'composer.json'));
    expect(config.mcp.serverName).toBe('my-cakephp-docs');
    expect(config.cakephp.version).toBe('5.5');
  });

  it('preserves unknown top-level keys written by a newer harness', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);

    const { configFile } = harnessPaths(root);
    const raw = JSON.parse(await readFile(configFile, 'utf8'));
    await writeFile(configFile, JSON.stringify({ ...raw, futureFeature: { enabled: true } }, null, 2));
    resetConfigCache();

    await loadConfig(root);
    await updateConfig(root, (config) => config);

    const after = JSON.parse(await readFile(configFile, 'utf8'));
    expect(after.futureFeature).toEqual({ enabled: true });
  });

  it('returns undefined when the project is not initialised', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    expect(await loadConfig(root)).toBeUndefined();
  });

  it('tells the user to run setup when config is missing', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await expect(requireConfig(root)).rejects.toMatchObject({
      hint: expect.stringContaining('cakephp-harness setup'),
    });
  });

  it('rejects a config written by a newer harness', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);

    const { configFile } = harnessPaths(root);
    const raw = JSON.parse(await readFile(configFile, 'utf8'));
    await writeFile(configFile, JSON.stringify({ ...raw, configVersion: 99 }));
    resetConfigCache();

    await expect(loadConfig(root)).rejects.toThrow(/newer version of cakephp-harness/);
  });

  it('reports malformed JSON actionably', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);
    resetConfigCache();

    await writeFile(harnessPaths(root).configFile, '{ broken');
    await expect(loadConfig(root)).rejects.toThrow(/not valid JSON/);
  });

  it('rejects a config that is not an object', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await ensureConfig(root, v54);
    resetConfigCache();

    await writeFile(harnessPaths(root).configFile, '[1,2,3]');
    await expect(loadConfig(root)).rejects.toThrow(/must contain a JSON object/);
  });
});
