/**
 * `cakephp-harness agent install` / `agent update`.
 *
 * Both run the same installer; "update" is the friendlier name for re-running
 * it. Local edits are preserved unless --force is given.
 */
import path from 'node:path';

import { requireCakePhpProject } from '../../../cakephp/project.js';
import { installAgents } from '../../../agent/installer.js';
import { loadConfig } from '../../../config/config.js';
import type { TemplateInstallResult } from '../../../install/template-installer.js';
import { logger } from '../../../logger.js';

export interface AgentCommandOptions {
  cwd?: string;
  force?: boolean;
}

export async function runAgentInstall(
  options: AgentCommandOptions = {},
): Promise<TemplateInstallResult> {
  const project = await requireCakePhpProject(options.cwd);
  // The agent references MCP tools by their namespaced names, so it needs the
  // configured server name. Falls back to the default before `init` has run.
  const config = await loadConfig(project.root);

  return installAgents({
    root: project.root,
    mcpServerName: config?.mcp.serverName,
    force: options.force,
  });
}

/** "cakephp-expert.md" -> "cakephp-expert" */
function agentNames(files: readonly string[]): string {
  return files.map((file) => path.basename(file, '.md')).join(', ');
}

export function reportAgentResult(result: TemplateInstallResult, verb: 'Installed' | 'Updated'): void {
  const relative = path.relative(process.cwd(), result.targetDir) || result.targetDir;
  const written = [...result.added, ...result.updated];
  const total = written.length + result.unchanged.length + result.skipped.length;

  if (written.length === 0 && result.skipped.length === 0) {
    logger.success(`CakePHP agents already current in ${relative} (${total})`);
  } else {
    logger.success(`${verb} CakePHP agents in ${relative}: ${agentNames(written)}`);
    if (result.unchanged.length > 0) {
      logger.info(`Unchanged: ${agentNames(result.unchanged)}`);
    }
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

export async function agentInstallCommand(options: AgentCommandOptions = {}): Promise<void> {
  reportAgentResult(await runAgentInstall(options), 'Installed');
}
