/**
 * The CakePHP version model.
 *
 * Upstream publishes documentation per *major line* only — there is no `5.4`
 * branch in cakephp/docs, the `5.x` branch IS the documentation for 5.4. So we
 * track two related but distinct things:
 *
 *   - `version`     the project's CakePHP version ("5.4"), for display/config
 *   - `docsLine`    the documentation corpus it maps to ("5.x")
 *
 * Version safety is defined at the major-line boundary: a 5.x project must
 * never be served 4.x documentation. Within a line, `5.x` is the authoritative
 * corpus for every 5.y release, because that is the granularity upstream offers.
 */
import { HarnessError } from '../../errors.js';

export interface CakePhpVersion {
  /** Exact version when resolved from composer.lock, e.g. "5.4.2". */
  exact?: string;
  /** Display version, "major.minor" when known, otherwise "major". */
  version: string;
  major: number;
  minor?: number;
  /** Documentation branch/corpus identifier, e.g. "5.x". */
  docsLine: string;
  /** Where the version came from. */
  source: 'composer.lock' | 'composer.json' | 'config' | 'explicit';
}

/**
 * Documentation lines that exist in cakephp/docs. Verified against the
 * repository's branch list. `1.3` is the odd one out — it predates the
 * `<major>.x` naming.
 */
const DOCS_LINE_BY_MAJOR: Record<number, string> = {
  1: '1.3',
  2: '2.x',
  3: '3.x',
  4: '4.x',
  5: '5.x',
  6: '6.x',
};

export const SUPPORTED_MAJORS = Object.keys(DOCS_LINE_BY_MAJOR).map(Number);

export function docsLineForMajor(major: number): string {
  const line = DOCS_LINE_BY_MAJOR[major];
  if (!line) {
    throw new HarnessError(`No CakePHP documentation is published for major version ${major}.`, {
      hint: `Known documentation lines: ${Object.values(DOCS_LINE_BY_MAJOR).join(', ')}.`,
    });
  }
  return line;
}

/** The major version number a docs line covers, e.g. "5.x" -> 5. */
export function majorForDocsLine(docsLine: string): number {
  const entry = Object.entries(DOCS_LINE_BY_MAJOR).find(([, line]) => line === docsLine);
  if (!entry) {
    throw new HarnessError(`Unknown CakePHP documentation line: ${docsLine}`, {
      hint: `Known documentation lines: ${Object.values(DOCS_LINE_BY_MAJOR).join(', ')}.`,
    });
  }
  return Number(entry[0]);
}

/**
 * Extracts the highest major.minor pair from a Composer version constraint.
 *
 * Composer constraints are varied: "^5.4", "~5.4.0", "5.4.*", ">=5.4 <6.0",
 * "^4.5 || ^5.0". We take the highest major mentioned — for an either/or
 * constraint the newest branch is the one a project is realistically on — and
 * the highest minor within it.
 */
export function parseConstraint(constraint: string): { major: number; minor?: number } | undefined {
  const matches = [...constraint.matchAll(/(\d+)(?:\.(\d+|[x*]))?/gi)];
  if (matches.length === 0) {
    return undefined;
  }

  let best: { major: number; minor?: number } | undefined;

  for (const match of matches) {
    const major = Number(match[1]);
    const rawMinor = match[2];
    const minor = rawMinor && /^\d+$/.test(rawMinor) ? Number(rawMinor) : undefined;

    if (!best || major > best.major || (major === best.major && (minor ?? -1) > (best.minor ?? -1))) {
      best = { major, minor };
    }
  }

  return best;
}

/** Parses an exact version such as "5.4.2" or "v5.4.2". */
export function parseExact(version: string): { major: number; minor?: number } | undefined {
  const match = /^v?(\d+)\.(\d+)/.exec(version.trim());
  if (!match) {
    return undefined;
  }
  return { major: Number(match[1]), minor: Number(match[2]) };
}

export function formatVersion(major: number, minor?: number): string {
  return minor === undefined ? String(major) : `${major}.${minor}`;
}

/** Builds a full CakePhpVersion from a major/minor pair. */
export function buildVersion(
  parts: { major: number; minor?: number },
  source: CakePhpVersion['source'],
  exact?: string,
): CakePhpVersion {
  return {
    exact,
    version: formatVersion(parts.major, parts.minor),
    major: parts.major,
    minor: parts.minor,
    docsLine: docsLineForMajor(parts.major),
    source,
  };
}

/**
 * Builds a version from a user-supplied string such as "5.4" or "5.x".
 * Used by `--version` flags.
 */
export function versionFromString(input: string, source: CakePhpVersion['source'] = 'explicit'): CakePhpVersion {
  const parts = parseConstraint(input);
  if (!parts) {
    throw new HarnessError(`Could not understand CakePHP version "${input}".`, {
      hint: 'Use a version like 5, 5.4 or 5.x.',
    });
  }
  return buildVersion(parts, source);
}
