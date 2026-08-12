/**
 * `cakephp-harness mcp status` — is the server registered, and can it answer?
 */
import path from 'node:path';

import { inspectRegistration } from '../../../mcp/claude-code.js';
import { logger } from '../../../logger.js';
import { loadContext } from '../../context.js';
import { collectStatus } from '../manuals/status.js';

export interface McpStatusOptions {
  cwd?: string;
  json?: boolean;
}

export async function mcpStatusCommand(options: McpStatusOptions = {}): Promise<void> {
  const { config, project } = await loadContext(options.cwd);
  const registration = await inspectRegistration(project.root, config.mcp.serverName);
  const manuals = await collectStatus({ cwd: options.cwd });

  const report = {
    serverName: config.mcp.serverName,
    transport: config.mcp.transport,
    registeredWithClaudeCode: registration.registered,
    configFile: registration.configFile,
    documentationReady: manuals.indexed,
    documentCount: manuals.documentCount,
    version: manuals.docsLine,
    tools: ['search_cakephp_manual', 'get_cakephp_manual', 'search_cakephp_api'],
  };

  if (options.json) {
    logger.print(JSON.stringify(report, null, 2));
    return;
  }

  logger.print(`Server name:      ${report.serverName}`);
  logger.print(`Transport:        ${report.transport}`);
  logger.print(`Documentation:    cakephp-${report.version}`);
  logger.print();

  if (registration.registered) {
    const relative = path.relative(process.cwd(), registration.configFile) || registration.configFile;
    logger.success(`Registered with Claude Code in ${relative}`);
    if (!registration.current) {
      logger.info('The entry differs from the default — assuming this is intentional.');
    }
  } else {
    logger.warn('Not registered with Claude Code');
    logger.print();
    logger.print('Run:');
    logger.print('  cakephp-harness setup');
  }

  if (report.documentationReady) {
    logger.success(`Documentation index ready — ${report.documentCount} documents`);
  } else {
    logger.warn('Documentation index is empty — the MCP tools will return an error');
    logger.print();
    logger.print('Run:');
    logger.print('  cakephp-harness manuals update');
  }

  logger.print();
  logger.print('Tools:');
  for (const tool of report.tools) {
    logger.print(`  ${tool}`);
  }
}
