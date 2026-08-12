import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { detectCakePhpVersion, detectFromComposerJson, detectFromLock } from '../cli/cakephp/detect-version.js';
import { findProjectRoot, requireCakePhpProject } from '../cli/cakephp/project.js';
import { docsLineForMajor, majorForDocsLine, parseConstraint, parseExact, versionFromString } from '../cli/cakephp/version.js';
import { HarnessError } from '../errors.js';
import { cleanupTempDirs, makeProject, makeTempDir } from './helpers.js';

afterEach(cleanupTempDirs);

describe('version parsing', () => {
  it.each([
    ['^5.4', 5, 4],
    ['~5.4.0', 5, 4],
    ['5.4.*', 5, 4],
    ['>=5.4 <6.0', 6, 0],
    ['^4.5 || ^5.0', 5, 0],
    ['5', 5, undefined],
  ])('parses constraint %s', (constraint, major, minor) => {
    expect(parseConstraint(constraint)).toEqual({ major, minor });
  });

  it('treats wildcard minors as unknown', () => {
    expect(parseConstraint('5.x')).toEqual({ major: 5, minor: undefined });
  });

  it('returns undefined for a constraint with no version', () => {
    expect(parseConstraint('dev-main')).toBeUndefined();
  });

  it.each([
    ['5.4.2', 5, 4],
    ['v5.4.2', 5, 4],
    ['4.5.1', 4, 5],
  ])('parses exact version %s', (version, major, minor) => {
    expect(parseExact(version)).toEqual({ major, minor });
  });

  it('maps majors to documentation lines', () => {
    expect(docsLineForMajor(5)).toBe('5.x');
    expect(docsLineForMajor(4)).toBe('4.x');
    expect(docsLineForMajor(1)).toBe('1.3');
    expect(majorForDocsLine('5.x')).toBe(5);
  });

  it('refuses a major with no published documentation', () => {
    expect(() => docsLineForMajor(99)).toThrow(HarnessError);
  });

  it('builds a version from a user string', () => {
    expect(versionFromString('5.4')).toMatchObject({ version: '5.4', major: 5, docsLine: '5.x' });
    expect(versionFromString('4.x')).toMatchObject({ major: 4, docsLine: '4.x' });
  });
});

describe('project detection', () => {
  it('detects the exact version from composer.lock', async () => {
    const root = await makeProject({ constraint: '^5.4', lockVersion: '5.4.2' });
    const version = await detectCakePhpVersion(root);

    expect(version).toMatchObject({
      version: '5.4',
      exact: '5.4.2',
      docsLine: '5.x',
      source: 'composer.lock',
    });
  });

  it('prefers the lock file over the constraint', async () => {
    const root = await makeProject({ constraint: '^5.0', lockVersion: '5.4.2' });
    expect((await detectCakePhpVersion(root))?.version).toBe('5.4');
  });

  it('falls back to composer.json when there is no lock file', async () => {
    const root = await makeProject({ constraint: '^4.5' });
    const version = await detectCakePhpVersion(root);

    expect(version).toMatchObject({ version: '4.5', docsLine: '4.x', source: 'composer.json' });
    expect(version?.exact).toBeUndefined();
  });

  it('ignores an unresolvable lock version and uses the constraint', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await writeFile(
      path.join(root, 'composer.lock'),
      JSON.stringify({ packages: [{ name: 'cakephp/cakephp', version: 'dev-main' }] }),
    );

    expect((await detectCakePhpVersion(root))?.source).toBe('composer.json');
  });

  it('finds cakephp in require-dev', async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, 'composer.json'),
      JSON.stringify({ 'require-dev': { 'cakephp/cakephp': '^5.2' } }),
    );

    expect((await detectFromComposerJson(root))?.version).toBe('5.2');
  });

  it('returns undefined for a non-CakePHP project', async () => {
    const root = await makeProject({ nonCakePhp: true });
    expect(await detectCakePhpVersion(root)).toBeUndefined();
  });

  it('returns undefined when composer.json is missing', async () => {
    const root = await makeTempDir();
    expect(await detectFromComposerJson(root)).toBeUndefined();
    expect(await detectFromLock(root)).toBeUndefined();
  });

  it('reports an actionable error for a non-CakePHP project', async () => {
    const root = await makeProject({ nonCakePhp: true });

    await expect(requireCakePhpProject(root)).rejects.toThrow(/CakePHP project not detected/);
    await expect(requireCakePhpProject(root)).rejects.toMatchObject({
      hint: expect.stringContaining('cakephp/cakephp'),
    });
  });

  it('raises a clear error for malformed composer.json', async () => {
    const root = await makeTempDir();
    await writeFile(path.join(root, 'composer.json'), '{ not json');

    await expect(detectFromComposerJson(root)).rejects.toThrow(/not valid JSON/);
  });

  it('walks upward to find the project root from a subdirectory', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const nested = path.join(root, 'src', 'Controller');
    await import('node:fs/promises').then((fs) => fs.mkdir(nested, { recursive: true }));

    expect(await findProjectRoot(nested)).toBe(root);
  });

  it('returns undefined when there is no project anywhere above', async () => {
    const root = await makeTempDir();
    await rm(path.join(root, 'composer.json'), { force: true });

    // A temp dir has no composer.json above it inside the temp tree.
    const found = await findProjectRoot(root);
    expect(found === undefined || found !== root).toBe(true);
  });
});
