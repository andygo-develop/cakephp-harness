/**
 * The `.cakephp-harness/config.json` schema.
 *
 * `configVersion` exists so future releases can migrate older files rather
 * than breaking on them. Unknown keys are preserved on write so that a newer
 * harness writing extra fields does not lose them when an older one saves.
 */
import { z } from 'zod';

export const CURRENT_CONFIG_VERSION = 1;

export const configSchema = z.object({
  configVersion: z.number().int().positive(),
  cakephp: z.object({
    /** Project version for display, "major.minor" when known, e.g. "5.4". */
    version: z.string(),
    /** Exact resolved version when known from composer.lock, e.g. "5.4.2". */
    exactVersion: z.string().optional(),
    /** Documentation corpus this project maps to, e.g. "5.x". */
    docsLine: z.string(),
  }),
  manuals: z.object({
    source: z.literal('official').default('official'),
    language: z.string().default('en'),
    /** Git repository the manuals are synced from. */
    repository: z.string().default('cakephp/docs'),
  }),
  index: z.object({
    engine: z.literal('sqlite').default('sqlite'),
    search: z.literal('bm25').default('bm25'),
  }),
  mcp: z.object({
    transport: z.literal('stdio').default('stdio'),
    /** Server name registered in Claude Code's .mcp.json. */
    serverName: z.string().default('cakephp-docs'),
  }),
  /**
   * Optional indexing of the project's own written specs and docs.
   *
   * Off by default: scanning a developer's repository is opt-in, and enabling
   * it is what `cakephp-harness specs index` does. Kept in a corpus entirely
   * separate from the framework manual so project notes can never be returned
   * as if they were CakePHP documentation.
   */
  specs: z
    .object({
      enabled: z.boolean().default(false),
      include: z.array(z.string()).default(['docs/**/*.md', 'specs/**/*.md', '*.md']),
      exclude: z
        .array(z.string())
        .default([
          'vendor/**',
          'node_modules/**',
          '.cakephp-harness/**',
          '.claude/**',
          'tmp/**',
          'logs/**',
        ]),
    })
    // prefault (not default): feeds `{}` through the schema so the inner
    // defaults apply, which also makes a partially-written `specs` block valid.
    .prefault({}),
});

export type HarnessConfig = z.infer<typeof configSchema>;

/** A partial config as it may appear on disk before defaults are applied. */
export type HarnessConfigInput = z.input<typeof configSchema>;

export function defaultConfig(cakephp: {
  version: string;
  exactVersion?: string;
  docsLine: string;
}): HarnessConfig {
  return configSchema.parse({
    configVersion: CURRENT_CONFIG_VERSION,
    cakephp,
    manuals: {},
    index: {},
    mcp: {},
  });
}
