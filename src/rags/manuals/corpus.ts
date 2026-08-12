/**
 * Version safety.
 *
 * This is the single place where "which documentation may this project see?"
 * is decided, and it is deliberately strict: a CakePHP 5.4 project is served
 * the 5.x corpus or nothing at all. There is no fallback to an adjacent major
 * version, because silently answering a 5.x question from 4.x documentation is
 * precisely the failure this tool exists to prevent.
 *
 * Both the CLI and the MCP server go through here.
 */
import { access } from 'node:fs/promises';

import { harnessPaths } from '../../cli/cakephp/project.js';
import { versionFromString } from '../../cli/cakephp/version.js';
import { HarnessError, commandHint } from '../../errors.js';
import type { HarnessConfig } from '../../generators/config-generator/schema.js';
import { ManualRepository } from './repository.js';

export interface ResolvedCorpus {
  repository: ManualRepository;
  /** Documentation line actually being searched, e.g. "5.x". */
  docsLine: string;
  lang: string;
  /** Project version for display, e.g. "5.4". */
  projectVersion: string;
  documentCount: number;
  close(): void;
}

export interface OpenCorpusOptions {
  root: string;
  config: HarnessConfig;
  /** Explicit `--version` override. Must still be a synchronised corpus. */
  versionOverride?: string;
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the index for the project's CakePHP version.
 * Throws an actionable error rather than degrading to another version.
 */
export async function openCorpus(options: OpenCorpusOptions): Promise<ResolvedCorpus> {
  const paths = harnessPaths(options.root);
  const lang = options.config.manuals.language;

  const requested = options.versionOverride
    ? versionFromString(options.versionOverride)
    : undefined;

  const docsLine = requested?.docsLine ?? options.config.cakephp.docsLine;
  const projectVersion = requested?.version ?? options.config.cakephp.version;

  if (!(await fileExists(paths.indexFile))) {
    throw new HarnessError(`CakePHP ${projectVersion} documentation index is missing.`, {
      hint: commandHint('cakephp-harness manuals update'),
    });
  }

  const repository = ManualRepository.open(paths.indexFile);
  const documentCount = repository.countDocuments(docsLine, lang);

  if (documentCount === 0) {
    // Report what *is* available so the message is diagnostic, but never use it.
    const available = repository
      .listManualVersions()
      .filter((row) => row.documentCount > 0)
      .map((row) => `cakephp-${row.docsLine} (${row.lang}, ${row.documentCount} documents)`);
    repository.close();

    const availability =
      available.length > 0
        ? `\n\nIndexed documentation for other versions is present but will not be used:\n${available
            .map((line) => `  ${line}`)
            .join('\n')}`
        : '';

    throw new HarnessError(
      `CakePHP ${projectVersion} documentation has not been synchronized (corpus: cakephp-${docsLine}, language: ${lang}).`,
      {
        hint: `${commandHint(
          'cakephp-harness manuals sync',
          'cakephp-harness manuals index',
        )}\n\nOr in one step:\n\n  cakephp-harness manuals update${availability}`,
      },
    );
  }

  return {
    repository,
    docsLine,
    lang,
    projectVersion,
    documentCount,
    close: () => repository.close(),
  };
}
