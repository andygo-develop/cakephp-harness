/**
 * BM25 search over the documentation index.
 *
 * The interesting problem here is that raw developer queries are not valid
 * FTS5 syntax. `Cake\ORM\Table`, `find()`, `$this->Articles` and `belongsToMany?`
 * all contain characters FTS5 treats as operators or simply rejects, so a naive
 * `MATCH ?` throws a syntax error on exactly the queries developers type most.
 *
 * We therefore tokenise the query ourselves and re-emit it as quoted terms,
 * then widen the search in stages until something matches.
 */
import type { ManualRepository, SearchHit } from './repository.js';

export interface SearchOptions {
  repository: ManualRepository;
  docsLine: string;
  lang: string;
  query: string;
  limit?: number;
}

/** Quotes a term for FTS5, doubling any embedded quotes. */
function quote(term: string): string {
  return `"${term.replace(/"/g, '""')}"`;
}

/**
 * Splits a query into FTS5-safe terms.
 *
 * Double-quoted runs are preserved as phrases; everything else is split on
 * non-alphanumeric characters, which naturally turns `Cake\ORM\Table` into
 * three terms and `find()` into one.
 */
export function tokenizeQuery(query: string): string[] {
  const terms: string[] = [];
  const phrasePattern = /"([^"]+)"/g;

  let remainder = query;
  for (const match of query.matchAll(phrasePattern)) {
    const phrase = match[1]!.trim();
    if (phrase) {
      terms.push(phrase.replace(/[^\p{L}\p{N}_ ]+/gu, ' ').replace(/\s+/g, ' ').trim());
    }
    remainder = remainder.replace(match[0], ' ');
  }

  for (const token of remainder.split(/[^\p{L}\p{N}_]+/u)) {
    if (token) {
      terms.push(token);
    }
  }

  return terms.filter(Boolean);
}

/** Builds an FTS5 MATCH expression joining terms with the given operator. */
export function buildMatchExpression(terms: readonly string[], operator: 'AND' | 'OR' = 'AND'): string {
  return terms.map(quote).join(` ${operator} `);
}

/** Prefix variant, used as the last widening step: `middlew*` matches middleware. */
function buildPrefixExpression(terms: readonly string[]): string {
  return terms.map((term) => (/[\p{L}\p{N}_]$/u.test(term) ? `${quote(term)} *` : quote(term))).join(' OR ');
}

export interface SearchOutcome {
  hits: SearchHit[];
  /** Which pass produced the hits — useful with --verbose. */
  strategy: 'all-terms' | 'any-term' | 'prefix' | 'none';
  terms: string[];
}

/**
 * Searches one corpus. Callers must have resolved the corpus already —
 * see `openCorpus`, which is what enforces version safety.
 */
export function searchManuals(options: SearchOptions): SearchOutcome {
  const terms = tokenizeQuery(options.query);
  const limit = options.limit ?? 5;

  if (terms.length === 0) {
    return { hits: [], strategy: 'none', terms };
  }

  const run = (matchExpression: string): SearchHit[] =>
    options.repository.search({
      matchExpression,
      docsLine: options.docsLine,
      lang: options.lang,
      limit,
    });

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

  const prefix = run(buildPrefixExpression(terms));
  return {
    hits: prefix,
    strategy: prefix.length > 0 ? 'prefix' : 'none',
    terms,
  };
}
