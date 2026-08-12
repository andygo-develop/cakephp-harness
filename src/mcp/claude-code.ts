/**
 * Registering the documentation server in Claude Code's project MCP config.
 *
 * `.mcp.json` at the project root is read by Claude Code and is normally
 * committed, so registering once gives the whole team the server.
 *
 * This code is deliberately conservative: it merges into whatever is already
 * there, never rewrites or removes another server's entry, and leaves an
 * existing entry for our own server alone if a developer has customised it.
 */
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { HarnessError } from '../errors.js';

export const MCP_CONFIG_FILE = '.mcp.json';

export interface McpServerEntry {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface McpConfigFile {
  mcpServers?: Record<string, McpServerEntry>;
  [key: string]: unknown;
}

/** The entry we install. `npx` resolves a local or global install alike. */
export function desiredEntry(): McpServerEntry {
  return { command: 'npx', args: ['-y', 'cakephp-harness', 'mcp', 'start'] };
}

export interface RegistrationState {
  configFile: string;
  /** .mcp.json exists. */
  fileExists: boolean;
  /** Our server name is present. */
  registered: boolean;
  /** Present and pointing at this package's `mcp start`. */
  current: boolean;
  /** Other servers already configured, left untouched. */
  otherServers: string[];
}

function isSameEntry(entry: McpServerEntry | undefined, desired: McpServerEntry): boolean {
  if (!entry) {
    return false;
  }
  return (
    entry.command === desired.command &&
    JSON.stringify(entry.args ?? []) === JSON.stringify(desired.args ?? [])
  );
}

async function readConfig(configFile: string): Promise<McpConfigFile | undefined> {
  let raw: string;
  try {
    raw = await readFile(configFile, 'utf8');
  } catch {
    return undefined;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed as McpConfigFile;
  } catch (cause) {
    throw new HarnessError(`${MCP_CONFIG_FILE} exists but is not valid JSON.`, {
      hint: `Fix or remove it, then re-run:\n\n  ${configFile}`,
      cause,
    });
  }
}

export async function inspectRegistration(root: string, serverName: string): Promise<RegistrationState> {
  const configFile = path.join(root, MCP_CONFIG_FILE);
  const config = await readConfig(configFile);
  const servers = config?.mcpServers ?? {};
  const entry = servers[serverName];

  return {
    configFile,
    fileExists: Boolean(config),
    registered: Boolean(entry),
    current: isSameEntry(entry, desiredEntry()),
    otherServers: Object.keys(servers).filter((name) => name !== serverName),
  };
}

export interface RegisterResult extends RegistrationState {
  changed: boolean;
}

/**
 * Adds our server to `.mcp.json`, preserving every other key and server.
 * Does nothing when an entry for this server already exists.
 */
export async function registerServer(root: string, serverName: string): Promise<RegisterResult> {
  const state = await inspectRegistration(root, serverName);

  // An existing entry may have been customised deliberately — don't touch it.
  if (state.registered) {
    return { ...state, changed: false };
  }

  const configFile = state.configFile;
  const config = (await readConfig(configFile)) ?? {};
  const servers = { ...(config.mcpServers ?? {}), [serverName]: desiredEntry() };
  const next: McpConfigFile = { ...config, mcpServers: servers };

  const temp = `${configFile}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  await rename(temp, configFile);

  return { ...(await inspectRegistration(root, serverName)), changed: true };
}
