/**
 * BM25 search over the project spec index.
 *
 * Shares the manual searcher's FTS5 escaping and widening strategy, so a query
 * like `Cake\ORM\Table` or `invoice()` behaves the same in both corpora.
 */
import { access } from 'node:fs/promises';
import path from 'node:path';

import { harnessPaths } from '../../cli/cakephp/project.js';
import { HarnessError, commandHint } from '../../errors.js';
import { buildMatchExpression, tokenizeQuery } from '../manuals/search.js';
import { SpecRepository, type SpecHit } from './repository.js';

/** Location of the project spec index — separate from the manual index. */
export function specIndexFile(root: string): string {
  return path.join(harnessPaths(root).indexDir, 'specs.sqlite');
}

export interface SpecSearchOutcome {
  hits: SpecHit[];
  strategy: 'all-terms' | 'any-term' | 'prefix' | 'none';
  terms: string[];
}

export function searchSpecs(options: {
  repository: SpecRepository;
  query: string;
  limit?: number;
}): SpecSearchOutcome {
  const terms = tokenizeQuery(options.query);
  const limit = options.limit ?? 5;

  if (terms.length === 0) {
    return { hits: [], strategy: 'none', terms };
  }

  const run = (expression: string): SpecHit[] => options.repository.search(expression, limit);

  const all = run(buildMatchExpression(terms, 'AND'));
  if (all.length > 0) {
    return { hits: all, strategy: 'all-terms', terms };
  }

  if (terms.length > 1) {
    const any = run(buildMatchExpression(terms, 'OR'));
    if (any.length > 0) {
      return { hits: any, strategy: 'any-term', terms };
    }
  }

  const prefix = run(terms.map((term) => `"${term.replace(/"/g, '""')}" *`).join(' OR '));
  return { hits: prefix, strategy: prefix.length > 0 ? 'prefix' : 'none', terms };
}

export interface OpenSpecCorpusOptions {
  root: string;
  enabled: boolean;
}

export interface ResolvedSpecCorpus {
  repository: SpecRepository;
  documentCount: number;
  close(): void;
}

/**
 * Opens the spec index, or explains how to create it.
 *
 * Spec indexing is opt-in, so "not enabled" and "enabled but empty" are
 * different situations and get different guidance.
 */
export async function openSpecCorpus(options: OpenSpecCorpusOptions): Promise<ResolvedSpecCorpus> {
  const indexFile = specIndexFile(options.root);

  let exists = true;
  try {
    await access(indexFile);
  } catch {
    exists = false;
  }

  if (!exists) {
    throw new HarnessError(
      options.enabled
        ? 'The project spec index has not been built yet.'
        : 'Project spec search is not enabled for this project.',
      { hint: commandHint('cakephp-harness specs index') },
    );
  }

  const repository = SpecRepository.open(indexFile);
  const documentCount = repository.count();

  if (documentCount === 0) {
    repository.close();
    throw new HarnessError('The project spec index is empty — no matching files were found.', {
      hint:
        'Check the include patterns in .cakephp-harness/config.json, then run:\n\n' +
        '  cakephp-harness specs index',
    });
  }

  return { repository, documentCount, close: () => repository.close() };
}
