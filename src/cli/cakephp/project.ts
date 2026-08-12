/**
 * Locating and describing the CakePHP project we are operating on.
 */
import { access, stat } from 'node:fs/promises';
import path from 'node:path';

import { notACakePhpProject } from '../../errors.js';
import { detectCakePhpVersion } from './detect-version.js';
import type { CakePhpVersion } from './version.js';

export const HARNESS_DIR = '.cakephp-harness';

export interface CakePhpProject {
  /** Absolute path to the project root (the directory holding composer.json). */
  root: string;
  /** Absolute path to `<root>/.cakephp-harness`. */
  harnessDir: string;
  version: CakePhpVersion;
}

async function exists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function isDirectory(target: string): Promise<boolean> {
  try {
    return (await stat(target)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Walks upward looking for a project root, preferring a directory that already
 * has a harness directory, then falling back to the nearest composer.json.
 * This lets commands run from a subdirectory of the project.
 */
export async function findProjectRoot(startDir: string = process.cwd()): Promise<string | undefined> {
  let current = path.resolve(startDir);
  let composerRoot: string | undefined;

  for (;;) {
    if (await isDirectory(path.join(current, HARNESS_DIR))) {
      return current;
    }
    if (!composerRoot && (await exists(path.join(current, 'composer.json')))) {
      composerRoot = current;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  return composerRoot;
}

/**
 * Resolves the CakePHP project for the current directory.
 * Throws an actionable error when this is not a CakePHP project.
 */
export async function requireCakePhpProject(startDir: string = process.cwd()): Promise<CakePhpProject> {
  const root = await findProjectRoot(startDir);
  if (!root) {
    throw notACakePhpProject(path.resolve(startDir));
  }

  const version = await detectCakePhpVersion(root);
  if (!version) {
    throw notACakePhpProject(root);
  }

  return { root, harnessDir: path.join(root, HARNESS_DIR), version };
}

/** Standard paths inside the harness directory. */
export function harnessPaths(root: string) {
  const harnessDir = path.join(root, HARNESS_DIR);
  return {
    harnessDir,
    configFile: path.join(harnessDir, 'config.json'),
    manualsDir: path.join(harnessDir, 'manuals'),
    indexDir: path.join(harnessDir, 'index'),
    indexFile: path.join(harnessDir, 'index', 'docs.sqlite'),
    cacheDir: path.join(harnessDir, 'cache'),
    /** Where a given documentation line is stored, e.g. manuals/cakephp-5.x. */
    manualDir: (docsLine: string) => path.join(harnessDir, 'manuals', `cakephp-${docsLine}`),
    manualMetaFile: (docsLine: string) =>
      path.join(harnessDir, 'manuals', `cakephp-${docsLine}`, '.meta.json'),
  };
}

export type HarnessPaths = ReturnType<typeof harnessPaths>;
