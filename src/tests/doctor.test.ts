import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { harnessPaths } from '../cli/cakephp/project.js';
import { runInit } from '../cli/commands/init.js';
import {
  DOCTOR_COMMANDS,
  doctorCommand,
  runDoctor,
  type DoctorReport,
} from '../cli/commands/doctor.js';
import { resetConfigCache, updateConfig } from '../generators/config-generator/config.js';
import { installSkill } from '../generators/skill/installer.js';
import { cleanupTempDirs, makeIndexedProject, makeProject } from './helpers.js';

afterEach(async () => {
  vi.restoreAllMocks();
  await cleanupTempDirs();
});

const EXPECTED_ORDER = [
  'CakePHP project detected',
  'CakePHP version',
  'Manuals synchronized',
  'Documentation index available',
  'CakePHP Skill installed',
  'MCP server available',
  'search_cakephp_manual available',
  'get_cakephp_manual available',
  'search_cakephp_api available',
];

const statusOf = (report: DoctorReport, id: string) =>
  report.checks.find((check) => check.id === id)?.status;

async function capture(run: () => Promise<void>): Promise<string> {
  let output = '';
  const sink = (chunk: unknown): boolean => {
    output += String(chunk);
    return true;
  };
  vi.spyOn(process.stdout, 'write').mockImplementation(sink as never);
  vi.spyOn(process.stderr, 'write').mockImplementation(sink as never);
  try {
    await run();
  } finally {
    vi.restoreAllMocks();
  }
  return output;
}

/** A project with everything in place: config, manuals, index and Skill. */
async function makeHealthyProject(): Promise<string> {
  const { root } = await makeIndexedProject({ constraint: '^5.4' });
  await installSkill({ root });
  return root;
}

describe('doctor on a healthy project', () => {
  it('passes every check', async () => {
    const report = await runDoctor(await makeHealthyProject());

    expect(report.ok).toBe(true);
    expect(report.checks.every((check) => check.status === 'ok')).toBe(true);
  });

  it('includes every public command in the report', async () => {
    const report = await runDoctor(await makeHealthyProject());

    expect(report.commands).toEqual(DOCTOR_COMMANDS);
    expect(report.commands.map((command) => command.command)).toEqual([
      'cakephp-harness setup',
      'cakephp-harness doctor',
      'cakephp-harness init',
      'cakephp-harness manuals sync',
      'cakephp-harness manuals index',
      'cakephp-harness manuals update',
      'cakephp-harness manuals search <query>',
      'cakephp-harness manuals status',
      'cakephp-harness manuals versions',
      'cakephp-harness specs index',
      'cakephp-harness specs search <query>',
      'cakephp-harness specs status',
      'cakephp-harness targets list',
      'cakephp-harness targets add <agent>',
      'cakephp-harness targets remove <agent>',
      'cakephp-harness targets install',
      'cakephp-harness skill install',
      'cakephp-harness skill update',
      'cakephp-harness agent install',
      'cakephp-harness agent update',
      'cakephp-harness mcp start',
      'cakephp-harness mcp status',
    ]);
  });

  it('reports the nine checks in the documented order', async () => {
    const report = await runDoctor(await makeHealthyProject());

    expect(report.checks).toHaveLength(9);
    expect(report.checks.map((check) => check.label.replace(/: .*$/, ''))).toEqual(EXPECTED_ORDER);
  });

  it('prints the expected ✓ lines', async () => {
    const root = await makeHealthyProject();
    const output = await capture(() => doctorCommand({ cwd: root }));

    expect(output).toContain('✓ CakePHP project detected');
    expect(output).toContain('✓ CakePHP version: 5.4');
    expect(output).toContain('✓ Manuals synchronized');
    expect(output).toContain('✓ Documentation index available');
    expect(output).toContain('✓ CakePHP Skill installed');
    expect(output).toContain('✓ MCP server available');
    expect(output).toContain('✓ search_cakephp_manual available');
    expect(output).toContain('✓ get_cakephp_manual available');
    expect(output).toContain('✓ search_cakephp_api available');
    expect(output).toContain('Available commands:');
    expect(output).toContain('cakephp-harness setup');
    expect(output).toContain('cakephp-harness specs search <query>');
    expect(output).toContain('cakephp-harness mcp status');
    expect(output).not.toContain('✗');
  });

  it('leaves the exit code alone when healthy', async () => {
    const root = await makeHealthyProject();
    process.exitCode = undefined;

    await capture(() => doctorCommand({ cwd: root }));
    expect(process.exitCode).toBeUndefined();
  });

  it('emits machine-readable JSON', async () => {
    const root = await makeHealthyProject();
    const output = await capture(() => doctorCommand({ cwd: root, json: true }));
    const report = JSON.parse(output) as DoctorReport;

    expect(report.ok).toBe(true);
    expect(report.checks).toHaveLength(9);
    expect(report.commands).toEqual(DOCTOR_COMMANDS);
  });

  it('blames only search when hybrid is configured but not yet embedded', async () => {
    // doctor is the setup health check, so it has to point at the actual
    // problem. The index itself is fine and reading a document by id works;
    // only hybrid *search* is unusable until the corpus is embedded.
    const root = await makeHealthyProject();
    await updateConfig(root, (current) => ({
      ...current,
      index: { ...current.index, searchStrategy: 'hybrid' as const },
    }));
    resetConfigCache();

    const report = await runDoctor(root);

    expect(statusOf(report, 'index')).toBe('ok');
    expect(statusOf(report, 'tool:get_cakephp_manual')).toBe('ok');
    expect(statusOf(report, 'tool:search_cakephp_manual')).toBe('fail');

    const hint = report.checks.find((check) => check.id === 'tool:search_cakephp_manual')?.hint;
    expect(hint).toMatch(/not been fully indexed with embeddings/);
    expect(hint).toMatch(/cakephp-harness manuals update/);
  });
});

describe('doctor on a broken project', () => {
  it('fails the first check outside a CakePHP project and skips the rest', async () => {
    const root = await makeProject({ nonCakePhp: true });
    const report = await runDoctor(root);

    expect(report.ok).toBe(false);
    expect(statusOf(report, 'project')).toBe('fail');
    expect(report.checks).toHaveLength(9);
    expect(report.checks.slice(1).every((check) => check.status === 'skip')).toBe(true);
  });

  it('does not throw when there is no project — it reports', async () => {
    const root = await makeProject({ nonCakePhp: true });
    await expect(runDoctor(root)).resolves.toBeDefined();
  });

  it('tells an uninitialised project to run setup', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const report = await runDoctor(root);

    expect(statusOf(report, 'project')).toBe('ok');
    expect(statusOf(report, 'version')).toBe('ok');
    expect(statusOf(report, 'manuals')).toBe('fail');
    expect(report.checks.find((check) => check.id === 'manuals')?.hint).toContain(
      'cakephp-harness setup',
    );
  });

  it('flags missing manuals and index but still starts the MCP server', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    await runInit(root);
    const report = await runDoctor(root);

    expect(statusOf(report, 'manuals')).toBe('fail');
    expect(statusOf(report, 'index')).toBe('fail');
    // The server deliberately starts without an index so its tools can explain why.
    expect(statusOf(report, 'mcp')).toBe('ok');
    expect(statusOf(report, 'tool:search_cakephp_manual')).toBe('skip');
  });

  it('flags a missing Skill without affecting the other checks', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const report = await runDoctor(root);

    expect(statusOf(report, 'skill')).toBe('fail');
    expect(statusOf(report, 'index')).toBe('ok');
    expect(statusOf(report, 'tool:search_cakephp_manual')).toBe('ok');
    expect(report.ok).toBe(false);
  });

  it('catches version drift at the version check', async () => {
    const root = await makeHealthyProject();
    await writeFile(
      path.join(root, 'composer.json'),
      JSON.stringify({ name: 'acme/blog', require: { 'cakephp/cakephp': '^6.0' } }, null, 2),
    );
    await rm(path.join(root, 'composer.lock'), { force: true });
    resetConfigCache();

    const report = await runDoctor(root);

    expect(statusOf(report, 'version')).toBe('fail');
    expect(report.checks.find((check) => check.id === 'version')?.hint).toContain(
      'Refusing to use CakePHP 5.x documentation',
    );
    expect(statusOf(report, 'index')).toBe('skip');
  });

  it('fails when the index file has been deleted', async () => {
    const root = await makeHealthyProject();
    await rm(harnessPaths(root).indexFile, { force: true });

    const report = await runDoctor(root);

    expect(statusOf(report, 'index')).toBe('fail');
    expect(report.checks.find((check) => check.id === 'index')?.hint).toContain(
      'cakephp-harness manuals update',
    );
  });

  it('sets a non-zero exit code and explains what to do', async () => {
    const root = await makeProject({ nonCakePhp: true });
    process.exitCode = undefined;

    const output = await capture(() => doctorCommand({ cwd: root }));

    expect(process.exitCode).toBe(1);
    expect(output).toContain('Some checks failed');
    process.exitCode = undefined;
  });

  it('collapses a repeated skip reason instead of printing it nine times', async () => {
    const root = await makeProject({ nonCakePhp: true });
    const output = await capture(() => doctorCommand({ cwd: root }));

    expect(output.split('no CakePHP project').length - 1).toBe(1);
    process.exitCode = undefined;
  });
});
