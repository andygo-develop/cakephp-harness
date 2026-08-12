/**
 * `cakephp-harness setup` — the one command a new developer runs.
 *
 * Detect → configure → install Skill → sync manuals → index → offer to register
 * the MCP server with Claude Code.
 *
 * Every step is idempotent, so re-running setup after a `git pull` is a normal,
 * safe way to bring a checkout up to date. The only step that touches files
 * outside `.cakephp-harness/` and `.claude/skills/` is the MCP registration,
 * which asks first.
 */
import path from 'node:path';

import { AGENT_NAMES } from '../../agent/installer.js';
import { logger } from '../../logger.js';
import { inspectRegistration, registerServer } from '../../mcp/claude-code.js';
import { confirm } from '../prompt.js';
import { loadContext } from '../context.js';
import { reportAgentResult, runAgentInstall } from './agent/install.js';
import { runInit } from './init.js';
import { reportIndexResult, runIndex } from './manuals/index.js';
import { reportSkillResult, runSkillInstall } from './skill/install.js';
import { runSync } from './manuals/sync.js';

export interface SetupOptions {
  cwd?: string;
  /** Assume yes for the MCP registration prompt (for CI and scripts). */
  yes?: boolean;
  /** Skip Claude Code MCP registration entirely. */
  mcp?: boolean;
  /** Skip manual synchronization (configuration and Skill only). */
  manuals?: boolean;
}

export async function setupCommand(options: SetupOptions = {}): Promise<void> {
  const step = (n: number, total: number, message: string): void =>
    logger.info(`[${n}/${total}] ${message}`);

  const withManuals = options.manuals !== false;
  const withMcp = options.mcp !== false;
  const total = 3 + (withManuals ? 2 : 0) + (withMcp ? 1 : 0);
  let n = 0;

  // 1. Detect and configure.
  step(++n, total, 'Detecting CakePHP project…');
  const init = await runInit(options.cwd);
  logger.success(
    `CakePHP ${init.version} detected — documentation line cakephp-${init.docsLine}` +
      (init.created ? ' (configuration created)' : ''),
  );

  // 2. Skill.
  step(++n, total, 'Installing the CakePHP Skill…');
  reportSkillResult(await runSkillInstall({ cwd: options.cwd }), 'Installed');

  // 3. CakePHP agents.
  step(++n, total, 'Installing the CakePHP agents…');
  reportAgentResult(await runAgentInstall({ cwd: options.cwd }), 'Installed');

  // 3 & 4. Manuals.
  if (withManuals) {
    step(++n, total, 'Synchronizing the CakePHP manuals…');
    const sync = await runSync({ cwd: options.cwd });
    logger.success(
      sync.changed
        ? `Synchronized ${sync.fileCount} files (commit ${sync.commit.slice(0, 7)})`
        : `Manuals already current (commit ${sync.commit.slice(0, 7)})`,
    );

    step(++n, total, 'Indexing the documentation…');
    reportIndexResult(await runIndex({ cwd: options.cwd }));
  }

  // 5. Claude Code MCP registration — the only step that asks.
  if (withMcp) {
    step(++n, total, 'Configuring the Claude Code MCP integration…');
    const { config, project } = await loadContext(options.cwd);
    const serverName = config.mcp.serverName;
    const state = await inspectRegistration(project.root, serverName);
    const relative = path.relative(process.cwd(), state.configFile) || state.configFile;

    if (state.registered) {
      logger.success(`Already registered as "${serverName}" in ${relative}`);
    } else {
      const description = state.fileExists
        ? `Add the "${serverName}" server to ${relative}?` +
          (state.otherServers.length > 0
            ? ` (${state.otherServers.length} existing server(s) will be left unchanged)`
            : '')
        : `Create ${relative} registering the "${serverName}" MCP server?`;

      if (await confirm(description, { assumeYes: options.yes })) {
        await registerServer(project.root, serverName);
        logger.success(`Registered "${serverName}" in ${relative}`);
      } else {
        logger.info('Skipped Claude Code registration');
        logger.print();
        logger.print('To register later, either re-run setup or add this to .mcp.json:');
        logger.print();
        logger.print(`  "${serverName}": {`);
        logger.print('    "command": "npx",');
        logger.print('    "args": ["-y", "cakephp-harness", "mcp", "start"]');
        logger.print('  }');
      }
    }
  }

  logger.print();
  logger.success('Setup complete');
  logger.print();
  logger.print('Try:');
  logger.print('  cakephp-harness manuals search "middleware queue"');
  logger.print();
  logger.print('In Claude Code you now have:');
  logger.print('  the cakephp Skill');
  logger.print(`  agents: ${AGENT_NAMES.join(', ')}`);
  logger.print('  MCP tools: search_cakephp_manual, get_cakephp_manual, search_cakephp_api');
  logger.print();
  logger.print('Restart Claude Code if it is already running.');
}
