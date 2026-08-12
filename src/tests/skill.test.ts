import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { installSkill, skillDirFor } from '../generators/skill/installer.js';
import { listTemplateFiles, templateRoot } from '../generators/skill/templates.js';
import { cleanupTempDirs, makeProject } from './helpers.js';

afterEach(cleanupTempDirs);

describe('skill templates', () => {
  it('ships a SKILL.md and a references directory', async () => {
    const files = await listTemplateFiles(templateRoot());

    expect(files).toContain('SKILL.md');
    expect(files.filter((file) => file.startsWith('references/')).length).toBeGreaterThanOrEqual(5);
  });

  it('gives SKILL.md the front matter Claude Code needs', async () => {
    const source = await readFile(path.join(templateRoot(), 'SKILL.md'), 'utf8');

    expect(source.startsWith('---\n')).toBe(true);
    expect(source).toMatch(/^name:\s*cakephp$/m);
    expect(source).toMatch(/^description:\s*\S+/m);
  });

  it('instructs the agent to consult the MCP instead of guessing', async () => {
    const source = await readFile(path.join(templateRoot(), 'SKILL.md'), 'utf8');

    expect(source).toContain('search_cakephp_manual');
    expect(source).toContain('get_cakephp_manual');
    expect(source).toMatch(/prefer .*verified|verified .*over/i);
  });

  it('documents project spec search as separate from framework docs', async () => {
    const source = await readFile(path.join(templateRoot(), 'SKILL.md'), 'utf8');

    expect(source).toContain('search_project_specs');
    expect(source).toContain('get_project_spec');
    expect(source).toMatch(/Project specs are separate/i);
    expect(source).toMatch(/framework; project specs explain this application's intended behaviour/i);
  });

  it('keeps the Skill small rather than duplicating the manual', async () => {
    const files = await listTemplateFiles(templateRoot());
    let total = 0;
    for (const file of files) {
      total += (await readFile(path.join(templateRoot(), file), 'utf8')).length;
    }

    // The manual is megabytes; the Skill is guidance and must stay compact.
    expect(total).toBeLessThan(80_000);
  });
});

describe('skill installation', () => {
  it('installs into .claude/skills/cakephp', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const result = await installSkill({ root });

    expect(result.skillDir).toBe(skillDirFor(root));
    expect(result.added).toContain('SKILL.md');
    expect(result.added.some((file) => file.startsWith('references/'))).toBe(true);

    const installed = await readFile(path.join(result.skillDir, 'SKILL.md'), 'utf8');
    expect(installed).toContain('name: cakephp');
  });

  it('is idempotent — reinstalling changes nothing', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const first = await installSkill({ root });
    const second = await installSkill({ root });

    expect(second.added).toEqual([]);
    expect(second.updated).toEqual([]);
    expect(second.skipped).toEqual([]);
    expect(second.unchanged.length).toBe(first.added.length);
  });

  it('preserves a file the developer has edited', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await installSkill({ root });

    const skillFile = path.join(skillDirFor(root), 'SKILL.md');
    await writeFile(skillFile, '---\nname: cakephp\n---\n\nMy project-specific rules.\n', 'utf8');

    const result = await installSkill({ root });

    expect(result.skipped).toContain('SKILL.md');
    expect(await readFile(skillFile, 'utf8')).toContain('My project-specific rules.');
  });

  it('overwrites local edits when forced', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await installSkill({ root });

    const skillFile = path.join(skillDirFor(root), 'SKILL.md');
    await writeFile(skillFile, 'replaced\n', 'utf8');

    const result = await installSkill({ root, force: true });

    expect(result.updated).toContain('SKILL.md');
    expect(await readFile(skillFile, 'utf8')).toContain('name: cakephp');
  });

  it('keeps treating a modified file as user-owned across repeated runs', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await installSkill({ root });

    const skillFile = path.join(skillDirFor(root), 'SKILL.md');
    await writeFile(skillFile, 'mine\n', 'utf8');

    await installSkill({ root });
    const third = await installSkill({ root });

    expect(third.skipped).toContain('SKILL.md');
    expect(await readFile(skillFile, 'utf8')).toBe('mine\n');
  });

  it('restores a file the developer deleted', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await installSkill({ root });

    const { rm } = await import('node:fs/promises');
    await rm(path.join(skillDirFor(root), 'references', 'orm.md'));

    const result = await installSkill({ root });
    expect(result.added).toContain('references/orm.md');
  });

  it('writes a manifest describing what it installed', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await installSkill({ root });

    const manifest = JSON.parse(
      await readFile(path.join(skillDirFor(root), '.cakephp-harness-manifest.json'), 'utf8'),
    );

    expect(manifest.templateSet).toBe('skill:cakephp');
    expect(Object.keys(manifest.files)).toContain('SKILL.md');
  });
});
