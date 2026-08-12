/**
 * `cakephp-harness skill update` — refresh the installed Skill from the
 * templates bundled with the current version of the package.
 */
import { logger } from '../../../logger.js';
import { reportSkillResult, runSkillInstall, type SkillCommandOptions } from './install.js';

export async function skillUpdateCommand(options: SkillCommandOptions = {}): Promise<void> {
  const result = await runSkillInstall(options);
  reportSkillResult(result, 'Updated');

  if (result.added.length + result.updated.length > 0) {
    logger.print();
    logger.print('Restart Claude Code to pick up the updated Skill.');
  }
}
