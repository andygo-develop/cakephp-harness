import { describe, expect, it } from 'vitest';

import { hashContent, parsePage, sectionForPath, urlForPath } from '../rags/manuals/parser.js';
import { parseFrontMatter, slugify, splitFrontMatter, toExcerpt } from '../rags/manuals/normalizer.js';
import { FIXTURE_DOCS } from './helpers.js';

const parse = (path: string, source: string) =>
  parsePage({ docsLine: '5.x', lang: 'en', path, source });

describe('normalizer', () => {
  it('splits front matter from the body', () => {
    const { frontMatter, body } = splitFrontMatter('---\ntitle: "X"\n---\n# Heading\n');
    expect(frontMatter).toBe('title: "X"');
    expect(body).toBe('# Heading\n');
  });

  it('handles a document with no front matter', () => {
    const { frontMatter, body } = splitFrontMatter('# Heading\n');
    expect(frontMatter).toBeUndefined();
    expect(body).toBe('# Heading\n');
  });

  it('reads quoted and unquoted scalars', () => {
    const meta = parseFrontMatter('title: "Query Builder"\ndescription: Plain text\nempty:');
    expect(meta).toEqual({ title: 'Query Builder', description: 'Plain text' });
  });

  it.each([
    ['Database Queries', 'database-queries'],
    ['The `SelectQuery` Object', 'the-selectquery-object'],
    ['find()', 'find'],
    ['BelongsToMany Associations', 'belongstomany-associations'],
  ])('slugifies %s', (heading, slug) => {
    expect(slugify(heading)).toBe(slug);
  });

  it('unwraps markdown escapes and emphasis in excerpts', () => {
    expect(toExcerpt('`class` Cake\\\\ORM\\\\**Table** provides access')).toContain('Cake\\ORM\\Table');
  });

  it('truncates long excerpts on a word boundary', () => {
    const excerpt = toExcerpt('word '.repeat(200), 50);
    expect(excerpt.length).toBeLessThanOrEqual(51);
    expect(excerpt.endsWith('…')).toBe(true);
  });
});

describe('paths and urls', () => {
  it('derives a section label from the directory', () => {
    expect(sectionForPath('orm/query-builder.md')).toBe('ORM');
    expect(sectionForPath('controllers/middleware.md')).toBe('Controllers');
    expect(sectionForPath('core-libraries/events.md')).toBe('Core Libraries');
  });

  it('derives a section for a root-level page', () => {
    expect(sectionForPath('controllers.md')).toBe('Controllers');
  });

  it('builds the public book URL', () => {
    expect(urlForPath('5.x', 'en', 'orm/query-builder.md')).toBe(
      'https://book.cakephp.org/5/en/orm/query-builder.html',
    );
  });

  it('appends the heading anchor', () => {
    expect(urlForPath('5.x', 'en', 'orm/query-builder.md', 'the-selectquery-object')).toBe(
      'https://book.cakephp.org/5/en/orm/query-builder.html#the-selectquery-object',
    );
  });

  it('uses the major version number for the URL, not the docs line', () => {
    expect(urlForPath('4.x', 'en', 'orm.md')).toContain('book.cakephp.org/4/en/');
  });
});

describe('page parsing', () => {
  const chunks = parse('orm/query-builder.md', FIXTURE_DOCS['orm/query-builder.md']!);

  it('produces an intro chunk plus one per H2', () => {
    expect(chunks.map((chunk) => chunk.heading)).toEqual([
      undefined,
      'The SelectQuery Object',
      'Selecting Rows',
    ]);
  });

  it('takes the title from front matter and applies it to every chunk', () => {
    expect(chunks.every((chunk) => chunk.title === 'Query Builder')).toBe(true);
  });

  it('does not treat a # comment inside a code fence as a heading', () => {
    const selectQuery = chunks.find((chunk) => chunk.heading === 'The SelectQuery Object')!;
    expect(selectQuery.content).toContain('This hash must not be treated as a heading');
    expect(chunks.some((chunk) => chunk.heading?.includes('This hash'))).toBe(false);
  });

  it('generates stable, unique ids', () => {
    const ids = chunks.map((chunk) => chunk.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[1]).toBe('5.x:en:orm/query-builder.md#the-selectquery-object');
    expect(ids[0]).toBe('5.x:en:orm/query-builder.md#_intro');
  });

  it('is deterministic across runs', () => {
    const again = parse('orm/query-builder.md', FIXTURE_DOCS['orm/query-builder.md']!);
    expect(again.map((c) => [c.id, c.hash])).toEqual(chunks.map((c) => [c.id, c.hash]));
  });

  it('changes the hash when content changes, but keeps the id', () => {
    const edited = parse(
      'orm/query-builder.md',
      FIXTURE_DOCS['orm/query-builder.md']!.replace('fluent interface', 'chainable interface'),
    );
    expect(edited[0]!.id).toBe(chunks[0]!.id);
    expect(edited[0]!.hash).not.toBe(chunks[0]!.hash);
  });

  it('carries version, section and url onto every chunk', () => {
    for (const chunk of chunks) {
      expect(chunk.docsLine).toBe('5.x');
      expect(chunk.section).toBe('ORM');
      expect(chunk.url).toContain('book.cakephp.org/5/en/orm/query-builder.html');
    }
  });

  it('deduplicates anchors when headings repeat', () => {
    const repeated = parse('x/y.md', '# Page\n\n## Options\n\na\n\n## Options\n\nb\n');
    expect(repeated.map((chunk) => chunk.anchor)).toEqual(['options', 'options-1']);
  });

  it('falls back to the H1 when there is no front-matter title', () => {
    const [chunk] = parse('x/y.md', '# Fallback Title\n\nBody text.\n');
    expect(chunk!.title).toBe('Fallback Title');
  });

  it('falls back to the filename when there is no heading at all', () => {
    const [chunk] = parse('x/some-page.md', 'Just body text.\n');
    expect(chunk!.title).toBe('Some Page');
  });

  it('skips empty sections', () => {
    const parsed = parse('x/y.md', '# Page\n\n## Empty\n\n## Real\n\nContent.\n');
    expect(parsed.map((chunk) => chunk.heading)).toEqual(['Real']);
  });

  it('splits very large sections instead of emitting one huge chunk', () => {
    const huge = `# Page\n\n## Big\n\n${'paragraph text here.\n\n'.repeat(1200)}`;
    const parsed = parse('x/y.md', huge);
    expect(parsed.length).toBeGreaterThan(1);
    expect(parsed.every((chunk) => chunk.content.length <= 13_000)).toBe(true);
  });

  it('hashes content stably', () => {
    expect(hashContent('abc')).toBe(hashContent('abc'));
    expect(hashContent('abc')).not.toBe(hashContent('abd'));
  });
});
