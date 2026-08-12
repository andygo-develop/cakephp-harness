#!/usr/bin/env node
/**
 * CLI entry point.
 *
 * Commands are hierarchical (`manuals sync`, `skill install`, `mcp start`) so
 * the surface can grow without flattening into an unreadable list. The flat
 * legacy names are deliberately not part of the public API.
 */
import { Command } from 'commander';

import { isHarnessError } from '../errors.js';
import { logger } from '../logger.js';
import { agentInstallCommand } from './commands/agent/install.js';
import { agentUpdateCommand } from './commands/agent/update.js';
import { doctorCommand } from './commands/doctor.js';
import { initCommand } from './commands/init.js';
import { indexCommand } from './commands/manuals/index.js';
import { searchCommand } from './commands/manuals/search.js';
import { statusCommand } from './commands/manuals/status.js';
import { syncCommand } from './commands/manuals/sync.js';
import { updateCommand } from './commands/manuals/update.js';
import { versionsCommand } from './commands/manuals/versions.js';
import { mcpStartCommand } from './commands/mcp/start.js';
import { mcpStatusCommand } from './commands/mcp/status.js';
import { setupCommand } from './commands/setup.js';
import { specsIndexCommand } from './commands/specs/index.js';
import { specsSearchCommand } from './commands/specs/search.js';
import { specsStatusCommand } from './commands/specs/status.js';
import { skillInstallCommand } from './commands/skill/install.js';
import { skillUpdateCommand } from './commands/skill/update.js';

const program = new Command();

program
  .name('cakephp-harness')
  .description('Local AI development harness for CakePHP projects')
  .version(process.env.npm_package_version ?? '0.1.0', '-V, --version', 'Show the harness version')
  .option('--verbose', 'Show diagnostic output and stack traces', false)
  .hook('preAction', (thisCommand) => {
    logger.setVerbose(Boolean(thisCommand.opts().verbose));
  });

program
  .command('init')
  .description('Detect the CakePHP project and create .cakephp-harness/')
  .action(async () => {
    await initCommand();
  });

program
  .command('setup')
  .description('One-command setup: detect, configure, install the Skill, sync and index manuals')
  .option('-y, --yes', 'Answer yes to prompts (registers the MCP server without asking)', false)
  .option('--no-mcp', 'Skip Claude Code MCP registration')
  .option('--no-manuals', 'Skip downloading and indexing the manuals')
  .action(async (options: { yes: boolean; mcp: boolean; manuals: boolean }) => {
    await setupCommand({ yes: options.yes, mcp: options.mcp, manuals: options.manuals });
  });

program
  .command('doctor')
  .description('Check that the harness is correctly set up and the MCP tools work')
  .option('--json', 'Output machine-readable JSON', false)
  .action(async (options: { json: boolean }) => {
    await doctorCommand({ json: options.json });
  });

const manuals = program
  .command('manuals')
  .description('Synchronize, index and search the CakePHP manuals');

manuals
  .command('sync')
  .description('Download the official CakePHP documentation for this project')
  .option('--force', 'Re-download even if already up to date', false)
  .action(async (options: { force: boolean }) => {
    await syncCommand({ force: options.force });
  });

manuals
  .command('index')
  .description('Build the search index from the synchronized documentation')
  .option('--rebuild', 'Discard and rebuild the index from scratch', false)
  .action(async (options: { rebuild: boolean }) => {
    await indexCommand({ rebuild: options.rebuild });
  });

manuals
  .command('search <query...>')
  .description('Search the CakePHP documentation')
  .option('-l, --limit <n>', 'Maximum number of results', (value) => Number.parseInt(value, 10), 5)
  .option('--full', 'Print whole documents instead of excerpts', false)
  .option('--version <version>', 'Search a specific CakePHP version (must be synchronized)')
  .action(async (query: string[], options: { limit: number; full: boolean; version?: string }) => {
    await searchCommand(query.join(' '), {
      limit: options.limit,
      full: options.full,
      version: options.version,
    });
  });

manuals
  .command('update')
  .description('Synchronize the manuals and update the index (the usual command)')
  .option('--force', 'Re-download and rebuild the index from scratch', false)
  .action(async (options: { force: boolean }) => {
    await updateCommand({ force: options.force });
  });

manuals
  .command('status')
  .description('Show what is synchronized and indexed')
  .option('--json', 'Output machine-readable JSON', false)
  .action(async (options: { json: boolean }) => {
    await statusCommand({ json: options.json });
  });

manuals
  .command('versions')
  .description('List CakePHP documentation lines and their local status')
  .action(async () => {
    await versionsCommand();
  });

const skill = program.command('skill').description('Manage the CakePHP Claude Code Skill');

skill
  .command('install')
  .description('Install the CakePHP Skill into .claude/skills/cakephp/')
  .option('--force', 'Overwrite locally modified Skill files', false)
  .action(async (options: { force: boolean }) => {
    await skillInstallCommand({ force: options.force });
  });

skill
  .command('update')
  .description('Update the installed Skill, preserving local edits')
  .option('--force', 'Overwrite locally modified Skill files', false)
  .action(async (options: { force: boolean }) => {
    await skillUpdateCommand({ force: options.force });
  });

const specs = program
  .command('specs')
  .description("Index and search this project's own specs and documentation (optional)");

specs
  .command('index')
  .description("Index the project's spec files and enable project spec search")
  .option('--rebuild', 'Discard and rebuild the spec index from scratch', false)
  .action(async (options: { rebuild: boolean }) => {
    await specsIndexCommand({ rebuild: options.rebuild });
  });

specs
  .command('search <query...>')
  .description("Search this project's own specs")
  .option('-l, --limit <n>', 'Maximum number of results', (value) => Number.parseInt(value, 10), 5)
  .option('--full', 'Print whole documents instead of excerpts', false)
  .action(async (query: string[], options: { limit: number; full: boolean }) => {
    await specsSearchCommand(query.join(' '), { limit: options.limit, full: options.full });
  });

specs
  .command('status')
  .description('Show whether project spec search is enabled and current')
  .option('--json', 'Output machine-readable JSON', false)
  .action(async (options: { json: boolean }) => {
    await specsStatusCommand({ json: options.json });
  });

const agent = program
  .command('agent')
  .description('Manage the CakePHP Claude Code agents');

agent
  .command('install')
  .description('Install the CakePHP agents into .claude/agents/')
  .option('--force', 'Overwrite locally modified agent files', false)
  .action(async (options: { force: boolean }) => {
    await agentInstallCommand({ force: options.force });
  });

agent
  .command('update')
  .description('Update the installed agents, preserving local edits')
  .option('--force', 'Overwrite locally modified agent files', false)
  .action(async (options: { force: boolean }) => {
    await agentUpdateCommand({ force: options.force });
  });

const mcp = program.command('mcp').description('Manage the CakePHP documentation MCP server');

mcp
  .command('start')
  .description('Run the documentation MCP server on stdio (usually launched by Claude Code)')
  .action(async () => {
    await mcpStartCommand();
  });

mcp
  .command('status')
  .description('Show MCP registration and documentation readiness')
  .option('--json', 'Output machine-readable JSON', false)
  .action(async (options: { json: boolean }) => {
    await mcpStatusCommand({ json: options.json });
  });

/**
 * Prints expected failures as a message plus an actionable hint, with no stack
 * trace unless --verbose. Unexpected errors always show their stack, because
 * those are bugs.
 */
function reportError(error: unknown): number {
  if (isHarnessError(error)) {
    logger.error(error.message);
    if (error.hint) {
      process.stderr.write(`\n${error.hint}\n`);
    }
    if (logger.isVerbose() && error.stack) {
      process.stderr.write(`\n${error.stack}\n`);
    }
    return error.exitCode;
  }

  const err = error instanceof Error ? error : new Error(String(error));
  logger.error(err.message);
  process.stderr.write(`\n${err.stack ?? ''}\n`);
  return 1;
}

async function main(): Promise<void> {
  try {
    await program.parseAsync(process.argv);
  } catch (error) {
    process.exitCode = reportError(error);
  }
}

await main();
