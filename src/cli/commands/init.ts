/**
 * `cakephp-harness init` — prepare the project without downloading anything.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

import { harnessPaths, requireCakePhpProject } from '../../cakephp/project.js';
import { ensureConfig } from '../../config/config.js';
import { logger } from '../../logger.js';

export interface InitResult {
  root: string;
  created: boolean;
  versionChanged: boolean;
  version: string;
  docsLine: string;
}

export async function runInit(cwd: string = process.cwd()): Promise<InitResult> {
  const project = await requireCakePhpProject(cwd);
  const paths = harnessPaths(project.root);

  // mkdir -p is already idempotent; running init twice is a no-op here.
  for (const dir of [paths.harnessDir, paths.manualsDir, paths.indexDir, paths.cacheDir]) {
    await mkdir(dir, { recursive: true });
  }

  const { created, versionChanged } = await ensureConfig(project.root, project.version);

  return {
    root: project.root,
    created,
    versionChanged,
    version: project.version.version,
    docsLine: project.version.docsLine,
  };
}

export async function initCommand(cwd: string = process.cwd()): Promise<void> {
  const result = await runInit(cwd);
  const relative = path.relative(process.cwd(), result.root) || '.';

  logger.success(`CakePHP ${result.version} project detected in ${relative}`);

  if (result.created) {
    logger.success('Created .cakephp-harness/ with config.json, manuals/, index/ and cache/');
  } else if (result.versionChanged) {
    logger.success(`Updated configuration — CakePHP version is now ${result.version}`);
  } else {
    logger.info('Already initialised — configuration left unchanged');
  }

  logger.print();
  logger.print(`Documentation line: cakephp-${result.docsLine}`);
  logger.print();
  logger.print('Next:');
  logger.print('  cakephp-harness setup            full setup (skill + manuals + index + MCP)');
  logger.print('  cakephp-harness manuals update   download and index the manuals only');
}
