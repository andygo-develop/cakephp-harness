import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { rm } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';

import { harnessPaths } from '../cli/cakephp/project.js';
import { createMcpContext } from '../mcp/context.js';
import { createServer } from '../mcp/server.js';
import { runGetTool } from '../mcp/tools/get-manual.js';
import { runSearchApiTool } from '../mcp/tools/search-api.js';
import { runSearchTool } from '../mcp/tools/search-manual.js';
import { cleanupTempDirs, makeIndexedProject, makeProject } from './helpers.js';

afterEach(cleanupTempDirs);

/** Connects a real MCP client to the server over an in-memory transport. */
async function connect(root: string) {
  const server = createServer(createMcpContext(root));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });

  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return { client, close: () => client.close() };
}

describe('server startup and tool registration', () => {
  it('registers the manual tools and the project spec tools', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const { client, close } = await connect(root);

    try {
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name).sort()).toEqual([
        'get_cakephp_manual',
        'get_project_spec',
        'search_cakephp_api',
        'search_cakephp_manual',
        'search_project_specs',
      ]);
    } finally {
      await close();
    }
  });

  it('describes the two corpora as distinct so an agent does not conflate them', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const { client, close } = await connect(root);

    try {
      const { tools } = await client.listTools();
      const specs = tools.find((tool) => tool.name === 'search_project_specs')!;

      expect(specs.description).toMatch(/not CakePHP framework documentation/i);
      expect(client.getInstructions()).toMatch(/never present a project design note as/i);
    } finally {
      await close();
    }
  });

  it('advertises input schemas agents can call', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const { client, close } = await connect(root);

    try {
      const { tools } = await client.listTools();
      const search = tools.find((tool) => tool.name === 'search_cakephp_manual')!;

      expect(Object.keys(search.inputSchema.properties ?? {})).toEqual(['query', 'limit']);
      expect(search.inputSchema.required).toEqual(['query']);
      expect(search.description).toMatch(/CakePHP/);
    } finally {
      await close();
    }
  });

  it('starts even when the project has no index, so tools can explain why', async () => {
    const root = await makeProject({ constraint: '^5.4' });
    const { client, close } = await connect(root);

    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(5);
    } finally {
      await close();
    }
  });

  it('answers a real tools/call over the transport', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const { client, close } = await connect(root);

    try {
      const result = await client.callTool({
        name: 'search_cakephp_manual',
        arguments: { query: 'middleware queue', limit: 2 },
      });

      expect(result.isError ?? false).toBe(false);
      expect(result.structuredContent).toMatchObject({ version: '5.x', projectVersion: '5.4' });
    } finally {
      await close();
    }
  });
});

describe('search_cakephp_manual', () => {
  it('returns compact ranked results with a documentId', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runSearchTool(createMcpContext(root), { query: 'middleware queue', limit: 3 });

    expect(result.isError).toBeUndefined();
    const structured = result.structuredContent as {
      count: number;
      version: string;
      projectVersion: string;
      results: Array<Record<string, string>>;
    };

    expect(structured.version).toBe('5.x');
    expect(structured.projectVersion).toBe('5.4');
    expect(structured.count).toBeGreaterThan(0);
    expect(structured.results[0]).toMatchObject({
      title: expect.any(String),
      section: expect.any(String),
      version: '5.x',
      url: expect.stringContaining('book.cakephp.org/5/en/'),
      documentId: expect.any(String),
      excerpt: expect.any(String),
    });
  });

  it('returns excerpts rather than whole documents', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });
    const structured = result.structuredContent as { results: Array<{ excerpt: string }> };

    for (const hit of structured.results) {
      expect(hit.excerpt.length).toBeLessThanOrEqual(420);
    }
  });

  it('reports a missing index as an actionable tool error', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    await rm(harnessPaths(root).indexFile, { force: true });

    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('cakephp-harness manuals update');
  });

  it('refuses to answer from another major version', async () => {
    const { root } = await makeIndexedProject({ constraint: '^4.5', versions: ['5.x'] });
    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('has not been synchronized');
    expect(result.content[0]!.text).not.toContain('book.cakephp.org');
  });

  it('reports a non-CakePHP directory clearly', async () => {
    const root = await makeProject({ nonCakePhp: true });
    const result = await runSearchTool(createMcpContext(root), { query: 'middleware' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('CakePHP project not detected');
  });

  it('handles a query with no matches without erroring', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runSearchTool(createMcpContext(root), { query: 'zzzznotpresent' });

    expect(result.isError).toBeUndefined();
    expect((result.structuredContent as { count: number }).count).toBe(0);
  });
});

describe('get_cakephp_manual', () => {
  it('returns the full document and its metadata', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const context = createMcpContext(root);

    const search = await runSearchTool(context, { query: 'middleware queue', limit: 1 });
    const documentId = (search.structuredContent as { results: Array<{ documentId: string }> }).results[0]!
      .documentId;

    const result = await runGetTool(context, { documentId });

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({
      documentId,
      version: '5.x',
      projectVersion: '5.4',
      url: expect.stringContaining('book.cakephp.org'),
      content: expect.any(String),
    });
    expect(result.content[0]!.text).toContain('# Middleware');
  });

  it('reports an unknown documentId as an error', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runGetTool(createMcpContext(root), { documentId: 'does-not-exist' });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('search_cakephp_manual');
  });

  it('refuses a documentId belonging to a different CakePHP version', async () => {
    // 4.x is indexed in the same database, but the project is on 5.4.
    const { root } = await makeIndexedProject({ constraint: '^5.4', versions: ['5.x', '4.x'] });
    const result = await runGetTool(createMcpContext(root), {
      documentId: '4.x:en:controllers/middleware.md#using-middleware',
    });

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain('Refusing to return documentation');
  });
});

describe('search_cakephp_api', () => {
  it('finds a class name and reports which index answered', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runSearchApiTool(createMcpContext(root), { query: 'Cake\\ORM\\Table' });

    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ source: 'manual', version: '5.x' });
    expect((result.structuredContent as { count: number }).count).toBeGreaterThan(0);
  });

  it('does not claim a symbol exists when nothing matches', async () => {
    const { root } = await makeIndexedProject({ constraint: '^5.4' });
    const result = await runSearchApiTool(createMcpContext(root), { query: 'totallyMadeUpMethod' });

    expect((result.structuredContent as { count: number }).count).toBe(0);
    expect(result.content[0]!.text).toContain('do not assume it does');
  });
});
