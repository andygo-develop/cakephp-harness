/**
 * The `.cakephp-harness/config.json` schema.
 *
 * `configVersion` exists so future releases can migrate older files rather
 * than breaking on them. Unknown keys are preserved on write so that a newer
 * harness writing extra fields does not lose them when an older one saves.
 */
import { z } from 'zod';

import { TARGET_IDS } from '../targets/types.js';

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
    /** Server name registered in each coding agent's MCP configuration. */
    serverName: z.string().default('cakephp-docs'),
  }),
  /**
   * Which coding agents this project is set up for.
   *
   * Defaults to Claude Code so a config written before targets existed keeps
   * behaving exactly as it did. `init` proposes what it detects, but only when
   * creating the file — once this list is recorded it is the team's decision,
   * and detection must never quietly add to it.
   */
  targets: z.array(z.enum(TARGET_IDS)).min(1).default(['claude-code']),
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
          // Everything the harness installs for a coding agent. These hold
          // *framework* guidance; indexing them here would let CakePHP
          // conventions come back out of `search_project_specs` dressed as this
          // project's own requirements, which is exactly the mixing the two
          // separate corpora exist to prevent.
          '.claude/**',
          '.cursor/**',
          '.codex/**',
          '.gemini/**',
          '.opencode/**',
          'AGENTS.md',
          'CLAUDE.md',
          'GEMINI.md',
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

export function defaultConfig(
  cakephp: {
    version: string;
    exactVersion?: string;
    docsLine: string;
  },
  targets?: readonly HarnessConfig['targets'][number][],
): HarnessConfig {
  return configSchema.parse({
    configVersion: CURRENT_CONFIG_VERSION,
    cakephp,
    manuals: {},
    index: {},
    mcp: {},
    ...(targets && targets.length > 0 ? { targets: [...targets] } : {}),
  });
}
