/**
 * `cakephp-harness manuals update` — the everyday command: sync, then index
 * only what actually changed.
 */
import { ManualRepository } from '../../../rags/manuals/repository.js';
import { logger } from '../../../logger.js';
import { loadContext } from '../../context.js';
import { runIndex, reportIndexResult } from './index.js';
import { runSync } from './sync.js';

export interface UpdateCommandOptions {
  cwd?: string;
  force?: boolean;
}

export async function updateCommand(options: UpdateCommandOptions = {}): Promise<void> {
  const sync = await runSync({ cwd: options.cwd, force: options.force });

  if (sync.changed) {
    logger.success(`Synchronized ${sync.fileCount} files (commit ${sync.commit.slice(0, 7)})`);
  } else {
    logger.info(`Manuals already at commit ${sync.commit.slice(0, 7)}`);
  }

  // Even when the manuals did not change, the index may be missing or stale
  // (e.g. first run, or a previous run interrupted before indexing).
  if (!sync.changed && !options.force) {
    const { config, paths } = await loadContext(options.cwd);
    const repository = ManualRepository.open(paths.indexFile);
    try {
      const stored = repository.getManualVersion(config.cakephp.docsLine, config.manuals.language);
      if (stored && stored.commit === sync.commit && stored.documentCount > 0) {
        logger.success(`Everything is up to date — ${stored.documentCount} documents indexed`);
        return;
      }
    } finally {
      repository.close();
    }
  }

  reportIndexResult(await runIndex({ cwd: options.cwd, rebuild: options.force }));
}
