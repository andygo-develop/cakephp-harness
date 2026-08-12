/**
 * Builds the searchable index from synchronised Markdown.
 *
 * Indexing is incremental by content hash: a chunk whose hash is unchanged is
 * left alone, so re-running `manuals index` after an unchanged sync touches
 * nothing and reports zero work.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { HarnessError, commandHint } from '../../errors.js';
import { logger } from '../../logger.js';
import { parsePage } from './parser.js';
import type { ManualRepository } from './repository.js';

/**
 * Pages that exist only to drive the docs build (tables of contents, the 404
 * page). They contain no prose worth searching and would pollute results.
 */
const SKIPPED_FILES = new Set(['404.md', 'contents.md', 'epub-contents.md', 'pdf-contents.md']);

export interface IndexResult {
  docsLine: string;
  lang: string;
  files: number;
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
  total: number;
  durationMs: number;
}

/** Recursively lists Markdown files, relative to `root`, in a stable order. */
export async function listMarkdownFiles(root: string, prefix = ''): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(root, relative)));
    } else if (entry.isFile() && entry.name.endsWith('.md') && !SKIPPED_FILES.has(entry.name)) {
      files.push(relative);
    }
  }

  return files;
}

export interface IndexOptions {
  repository: ManualRepository;
  manualDir: string;
  docsLine: string;
  lang: string;
  commit?: string;
  source?: string;
  syncedAt?: string;
}

export async function indexManuals(options: IndexOptions): Promise<IndexResult> {
  const startedAt = Date.now();
  const files = await listMarkdownFiles(options.manualDir);

  if (files.length === 0) {
    throw new HarnessError(
      `No CakePHP ${options.docsLine} documentation found to index (language: ${options.lang}).`,
      { hint: commandHint('cakephp-harness manuals sync') },
    );
  }

  const existing = options.repository.hashesFor(options.docsLine, options.lang);
  const seen = new Set<string>();
  const updatedAt = new Date().toISOString();

  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (const file of files) {
    const source = await readFile(path.join(options.manualDir, file), 'utf8');
    const chunks = parsePage({
      docsLine: options.docsLine,
      lang: options.lang,
      path: file,
      source,
    });

    options.repository.transaction(() => {
      for (const chunk of chunks) {
        seen.add(chunk.id);
        const previous = existing.get(chunk.id);

        if (previous === undefined) {
          options.repository.insert(chunk, updatedAt);
          added += 1;
        } else if (previous !== chunk.hash) {
          options.repository.update(chunk, updatedAt);
          updated += 1;
        } else {
          unchanged += 1;
        }
      }
    });
  }

  const removedIds = [...existing.keys()].filter((id) => !seen.has(id));
  if (removedIds.length > 0) {
    options.repository.transaction(() => {
      options.repository.deleteByIds(removedIds);
    });
  }

  const total = options.repository.countDocuments(options.docsLine, options.lang);

  options.repository.recordManualVersion({
    docsLine: options.docsLine,
    lang: options.lang,
    commit: options.commit,
    source: options.source,
    syncedAt: options.syncedAt,
    indexedAt: updatedAt,
    documentCount: total,
  });

  if (added + updated + removedIds.length > 0) {
    options.repository.optimize();
  }

  const result: IndexResult = {
    docsLine: options.docsLine,
    lang: options.lang,
    files: files.length,
    added,
    updated,
    removed: removedIds.length,
    unchanged,
    total,
    durationMs: Date.now() - startedAt,
  };

  logger.debug(
    `Indexed ${result.files} files: +${result.added} ~${result.updated} -${result.removed} =${result.unchanged}`,
  );

  return result;
}
