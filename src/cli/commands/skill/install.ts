/**
 * `cakephp-harness skill install` / `skill update`.
 *
 * Both call the same installer — "update" is just the friendlier name for
 * re-running it, and both preserve local edits unless --force is given.
 */
import path from 'node:path';

import { requireCakePhpProject } from '../../../cakephp/project.js';
import { installSkill, type SkillInstallResult } from '../../../skill/installer.js';
import { loadConfig } from '../../../config/config.js';
import { logger } from '../../../logger.js';

export interface SkillCommandOptions {
  cwd?: string;
  force?: boolean;
}

export async function runSkillInstall(options: SkillCommandOptions = {}): Promise<SkillInstallResult> {
  const project = await requireCakePhpProject(options.cwd);
  const config = await loadConfig(project.root);

  return installSkill({
    root: project.root,
    mcpServerName: config?.mcp.serverName,
    force: options.force,
  });
}

export function reportSkillResult(result: SkillInstallResult, verb: 'Installed' | 'Updated'): void {
  const relative = path.relative(process.cwd(), result.skillDir) || result.skillDir;
  const written = result.added.length + result.updated.length;

  if (written === 0 && result.skipped.length === 0) {
    logger.success(`CakePHP Skill already current in ${relative}`);
  } else {
    logger.success(
      `${verb} CakePHP Skill in ${relative} ` +
        `(${result.added.length} new, ${result.updated.length} updated, ${result.unchanged.length} unchanged)`,
    );
  }

  if (result.skipped.length > 0) {
    logger.warn(`Kept ${result.skipped.length} locally modified file(s):`);
    for (const file of result.skipped) {
      logger.print(`    ${file}`);
    }
    logger.print();
    logger.print('Re-run with --force to overwrite them.');
  }
}

export async function skillInstallCommand(options: SkillCommandOptions = {}): Promise<void> {
  reportSkillResult(await runSkillInstall(options), 'Installed');
}
