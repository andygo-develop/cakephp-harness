/**
 * `cakephp-harness manuals index` — build the search index from synced files.
 *
 * (This file backs the `index` subcommand; it is not a barrel export.)
 */
import { readManualMeta } from '../../../rags/manuals/downloader.js';
import { indexManuals, type IndexResult } from '../../../rags/manuals/indexer.js';
import { ManualRepository } from '../../../rags/manuals/repository.js';
import { logger } from '../../../logger.js';
import { loadContext } from '../../context.js';

export interface IndexCommandOptions {
  cwd?: string;
  /** Discard the existing corpus and rebuild it from scratch. */
  rebuild?: boolean;
}

export async function runIndex(options: IndexCommandOptions = {}): Promise<IndexResult> {
  const { config, paths } = await loadContext(options.cwd);
  const docsLine = config.cakephp.docsLine;
  const lang = config.manuals.language;

  const meta = await readManualMeta(paths.manualMetaFile(docsLine));
  const repository = ManualRepository.open(paths.indexFile);

  try {
    if (options.rebuild) {
      repository.deleteCorpus(docsLine, lang);
    }

    return await indexManuals({
      repository,
      manualDir: paths.manualDir(docsLine),
      docsLine,
      lang,
      commit: meta?.commit,
      source: meta?.source,
      syncedAt: meta?.syncedAt,
    });
  } finally {
    repository.close();
  }
}

export function reportIndexResult(result: IndexResult): void {
  if (result.added + result.updated + result.removed === 0) {
    logger.success(`Index already current — ${result.total} documents, nothing to do`);
    return;
  }

  logger.success(
    `Indexed ${result.total} documents from ${result.files} files ` +
      `(+${result.added} new, ~${result.updated} changed, -${result.removed} removed) in ${result.durationMs}ms`,
  );
}

export async function indexCommand(options: IndexCommandOptions = {}): Promise<void> {
  reportIndexResult(await runIndex(options));
}
