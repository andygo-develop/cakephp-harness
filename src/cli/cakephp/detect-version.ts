/**
 * Detects the CakePHP version a project is actually running.
 *
 * composer.lock is preferred because it records the resolved version
 * ("5.4.2"), whereas composer.json only records the constraint ("^5.4") which
 * may span minors. We fall back to the constraint when there is no lock file.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { HarnessError } from '../../errors.js';
import { buildVersion, parseConstraint, parseExact, type CakePhpVersion } from './version.js';

export const CAKEPHP_PACKAGE = 'cakephp/cakephp';

interface ComposerJson {
  require?: Record<string, string>;
  'require-dev'?: Record<string, string>;
}

interface ComposerLock {
  packages?: Array<{ name?: string; version?: string }>;
  'packages-dev'?: Array<{ name?: string; version?: string }>;
}

async function readJson<T>(file: string): Promise<T | undefined> {
  let raw: string;
  try {
    raw = await readFile(file, 'utf8');
  } catch {
    return undefined;
  }

  try {
    return JSON.parse(raw) as T;
  } catch (cause) {
    throw new HarnessError(`${path.basename(file)} is not valid JSON.`, {
      hint: `Fix the syntax error in:\n\n  ${file}`,
      cause,
    });
  }
}

/** Reads the resolved cakephp/cakephp version from composer.lock, if present. */
export async function detectFromLock(projectRoot: string): Promise<CakePhpVersion | undefined> {
  const lock = await readJson<ComposerLock>(path.join(projectRoot, 'composer.lock'));
  if (!lock) {
    return undefined;
  }

  const packages = [...(lock.packages ?? []), ...(lock['packages-dev'] ?? [])];
  const entry = packages.find((pkg) => pkg.name === CAKEPHP_PACKAGE);
  if (!entry?.version) {
    return undefined;
  }

  const parts = parseExact(entry.version);
  if (!parts) {
    // e.g. "dev-main" — not a resolvable release, fall through to composer.json.
    return undefined;
  }

  return buildVersion(parts, 'composer.lock', entry.version.replace(/^v/, ''));
}

/** Reads the cakephp/cakephp constraint from composer.json, if present. */
export async function detectFromComposerJson(projectRoot: string): Promise<CakePhpVersion | undefined> {
  const composer = await readJson<ComposerJson>(path.join(projectRoot, 'composer.json'));
  if (!composer) {
    return undefined;
  }

  const constraint = composer.require?.[CAKEPHP_PACKAGE] ?? composer['require-dev']?.[CAKEPHP_PACKAGE];
  if (!constraint) {
    return undefined;
  }

  const parts = parseConstraint(constraint);
  if (!parts) {
    return undefined;
  }

  return buildVersion(parts, 'composer.json');
}

/**
 * Detects the project's CakePHP version, preferring the lock file.
 * Returns undefined when the project does not depend on CakePHP at all.
 */
export async function detectCakePhpVersion(projectRoot: string): Promise<CakePhpVersion | undefined> {
  return (await detectFromLock(projectRoot)) ?? (await detectFromComposerJson(projectRoot));
}
