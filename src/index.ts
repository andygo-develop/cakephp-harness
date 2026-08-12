/**
 * Programmatic entry point.
 *
 * The CLI is the primary interface, but the pieces are exported so the harness
 * can be embedded in other tooling (custom scripts, CI checks, editor plugins).
 */
export { detectCakePhpVersion, detectFromComposerJson, detectFromLock } from './cakephp/detect-version.js';
export {
  buildVersion,
  docsLineForMajor,
  majorForDocsLine,
  parseConstraint,
  parseExact,
  versionFromString,
  SUPPORTED_MAJORS,
  type CakePhpVersion,
} from './cakephp/version.js';
export { findProjectRoot, harnessPaths, requireCakePhpProject, type CakePhpProject } from './cakephp/project.js';

export { ensureConfig, loadConfig, requireConfig, saveConfig, updateConfig } from './config/config.js';
export { configSchema, defaultConfig, CURRENT_CONFIG_VERSION, type HarnessConfig } from './config/schema.js';

export { openCorpus, type ResolvedCorpus } from './manuals/corpus.js';
export {
  extractDocsTarball,
  fetchHeadCommit,
  readManualMeta,
  safeDocPath,
  syncManuals,
  type ManualMeta,
  type SyncResult,
} from './manuals/downloader.js';
export { indexManuals, listMarkdownFiles, type IndexResult } from './manuals/indexer.js';
export { hashContent, parsePage, sectionForPath, urlForPath, type ParsedChunk } from './manuals/parser.js';
export { ManualRepository, type SearchHit, type StoredDocument } from './manuals/repository.js';
export { buildMatchExpression, searchManuals, tokenizeQuery, type SearchOutcome } from './manuals/search.js';

export { createServer, startMcpServer, SERVER_NAME } from './mcp/server.js';
export { createMcpContext, type McpContext } from './mcp/context.js';
export { inspectRegistration, registerServer, type RegistrationState } from './mcp/claude-code.js';
export { MCP_ARGS, MCP_COMMAND, PACKAGE_NAME, mcpCommandLine } from './mcp/entry.js';

export {
  ALL_TARGETS,
  TARGETS,
  detectTargets,
  isTargetId,
  parseTargetIds,
  requireTarget,
} from './targets/registry.js';
export {
  TARGET_IDS,
  type FileOutcome,
  type TargetDefinition,
  type TargetId,
  type TargetPartResult,
} from './targets/types.js';
export {
  installTarget,
  installTargets,
  installInstructionsFor,
  installRolesFor,
  registerTargets,
  targetManifestFile,
  type TargetInstallResult,
} from './targets/install.js';
export {
  installInstructions,
  instructionsBody,
  instructionsInstalled,
  SHARED_REFERENCES_DIR,
  SHARED_ROLES_DIR,
} from './targets/instructions.js';
export { installRoles, opencodeTools } from './targets/roles.js';
export {
  inspectRegistrations,
  inspectTargetRegistration,
  registerTargetServer,
  type TargetRegistrationState,
} from './targets/mcp.js';
export {
  findBlock,
  installManagedBlock,
  removeManagedBlock,
  wrapBlock,
  BLOCK_END,
  BLOCK_START,
} from './targets/managed-block.js';

export { discoverSpecFiles, globToRegExp } from './specs/discovery.js';
export { indexSpecs, type SpecIndexResult } from './specs/indexer.js';
export { parseSpec, sectionForSpecPath, type SpecChunk } from './specs/parser.js';
export { SpecRepository, type SpecHit, type StoredSpec } from './specs/repository.js';
export { openSpecCorpus, searchSpecs, specIndexFile } from './specs/search.js';

export { installSkill, skillDirFor, type SkillInstallResult } from './skill/installer.js';
export { agentsDirFor, installAgents, AGENT_NAMES } from './agent/installer.js';
export {
  installTemplateSet,
  packageTemplateDir,
  render,
  type TemplateInstallResult,
} from './install/template-installer.js';

export { runDoctor, type DoctorCheck, type DoctorReport } from './cli/commands/doctor.js';

export { HarnessError, isHarnessError } from './errors.js';
