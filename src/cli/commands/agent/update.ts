/**
 * `cakephp-harness agent update` — refresh the installed agent definition from
 * the templates bundled with the current version of the package.
 */
import { logger } from '../../../logger.js';
import { reportAgentResult, runAgentInstall, type AgentCommandOptions } from './install.js';

export async function agentUpdateCommand(options: AgentCommandOptions = {}): Promise<void> {
  const result = await runAgentInstall(options);
  reportAgentResult(result, 'Updated');

  if (result.added.length + result.updated.length > 0) {
    logger.print();
    logger.print('Restart Claude Code to pick up the updated agent.');
  }
}
