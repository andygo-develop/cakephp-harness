/**
 * Security-focused tests for the sync layer.
 *
 * Downloaded archives are untrusted input, so the extraction guard is the most
 * safety-critical code in the package.
 */
import { mkdir, readdir, writeFile, symlink } from 'node:fs/promises';
import path from 'node:path';
import * as tar from 'tar';
import { afterEach, describe, expect, it } from 'vitest';

import { assertInside, extractDocsTarball, readManualMeta, safeDocPath } from '../rags/manuals/downloader.js';
import { cleanupTempDirs, makeTempDir } from './helpers.js';

afterEach(cleanupTempDirs);

describe('safeDocPath', () => {
  it('accepts a documentation file for the requested language', () => {
    expect(safeDocPath('docs-5.x/docs/en/orm/query-builder.md', 'en')).toBe('orm/query-builder.md');
  });

  it('rejects another language', () => {
    expect(safeDocPath('docs-5.x/docs/ja/orm/query-builder.md', 'en')).toBeUndefined();
  });

  it('rejects files outside the docs directory', () => {
    expect(safeDocPath('docs-5.x/README.md', 'en')).toBeUndefined();
    expect(safeDocPath('docs-5.x/.github/workflows/ci.yml', 'en')).toBeUndefined();
  });

  it('rejects non-Markdown files', () => {
    expect(safeDocPath('docs-5.x/docs/en/script.sh', 'en')).toBeUndefined();
    expect(safeDocPath('docs-5.x/docs/en/image.png', 'en')).toBeUndefined();
  });

  it.each([
    'docs-5.x/docs/en/../../../../etc/passwd.md',
    'docs-5.x/docs/en/../../escape.md',
    '../../../evil.md',
    'docs-5.x/docs/en/nested/../../../../evil.md',
  ])('rejects path traversal: %s', (entry) => {
    expect(safeDocPath(entry, 'en')).toBeUndefined();
  });

  it.each(['/etc/passwd.md', '/docs-5.x/docs/en/a.md', 'C:/Windows/system.md'])(
    'rejects absolute path: %s',
    (entry) => {
      expect(safeDocPath(entry, 'en')).toBeUndefined();
    },
  );

  it('rejects a path containing a null byte', () => {
    expect(safeDocPath('docs-5.x/docs/en/evil\0.md', 'en')).toBeUndefined();
  });

  it('normalises backslashes before validating', () => {
    expect(safeDocPath('docs-5.x\\docs\\en\\..\\..\\evil.md', 'en')).toBeUndefined();
  });
});

describe('assertInside', () => {
  it('allows a path within the root', () => {
    expect(() => assertInside('/tmp/manuals', '/tmp/manuals/orm/query.md')).not.toThrow();
  });

  it('rejects a sibling directory that shares a prefix', () => {
    expect(() => assertInside('/tmp/manuals', '/tmp/manuals-evil/x.md')).toThrow();
  });

  it('rejects an escaping path', () => {
    expect(() => assertInside('/tmp/manuals', '/tmp/manuals/../../etc/passwd')).toThrow();
  });
});

describe('extractDocsTarball', () => {
  /** Builds a tarball shaped like a GitHub branch archive. */
  async function buildTarball(): Promise<{ tarball: string; target: string }> {
    const workspace = await makeTempDir('tarball-');
    const source = path.join(workspace, 'src');
    const root = path.join(source, 'docs-5.x');

    await mkdir(path.join(root, 'docs', 'en', 'orm'), { recursive: true });
    await mkdir(path.join(root, 'docs', 'ja'), { recursive: true });

    await writeFile(path.join(root, 'docs', 'en', 'index.md'), '# Index\n');
    await writeFile(path.join(root, 'docs', 'en', 'orm', 'query-builder.md'), '# Query Builder\n');
    await writeFile(path.join(root, 'docs', 'ja', 'index.md'), '# 索引\n');
    await writeFile(path.join(root, 'README.md'), '# Repo readme\n');
    await writeFile(path.join(root, 'docs', 'en', 'script.sh'), 'rm -rf /\n');
    await symlink('/etc/passwd', path.join(root, 'docs', 'en', 'link.md'));

    const tarball = path.join(workspace, 'docs.tar.gz');
    await tar.c({ file: tarball, cwd: source, gzip: true }, ['docs-5.x']);

    return { tarball, target: path.join(workspace, 'out') };
  }

  it('extracts only English Markdown, stripping the archive prefix', async () => {
    const { tarball, target } = await buildTarball();
    const count = await extractDocsTarball(tarball, target, 'en');

    expect(count).toBe(2);
    expect(await readdir(target)).toEqual(expect.arrayContaining(['index.md', 'orm']));
    expect(await readdir(path.join(target, 'orm'))).toEqual(['query-builder.md']);
  });

  it('does not extract other languages, non-Markdown files or symlinks', async () => {
    const { tarball, target } = await buildTarball();
    await extractDocsTarball(tarball, target, 'en');

    const entries = await readdir(target, { recursive: true });
    expect(entries).not.toContain('script.sh');
    expect(entries).not.toContain('link.md');
    expect(entries).not.toContain('README.md');
    expect(entries.some((entry) => String(entry).includes('ja'))).toBe(false);
  });

  it('extracts a different language when asked', async () => {
    const { tarball, target } = await buildTarball();
    expect(await extractDocsTarball(tarball, target, 'ja')).toBe(1);
  });

  it('fails loudly when the archive has no documentation for the language', async () => {
    const { tarball, target } = await buildTarball();
    await expect(extractDocsTarball(tarball, target, 'de')).rejects.toThrow(/no de Markdown files/);
  });
});

describe('readManualMeta', () => {
  it('returns undefined when there is no metadata file', async () => {
    const dir = await makeTempDir();
    expect(await readManualMeta(path.join(dir, '.meta.json'))).toBeUndefined();
  });

  it('reads metadata back', async () => {
    const dir = await makeTempDir();
    const file = path.join(dir, '.meta.json');
    await writeFile(file, JSON.stringify({ framework: 'cakephp', version: '5.4', commit: 'abc' }));

    expect(await readManualMeta(file)).toMatchObject({ framework: 'cakephp', version: '5.4' });
  });
});
