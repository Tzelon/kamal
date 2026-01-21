import { parse as parseYAML } from 'yaml';
import type { DeployConfig, ResolvedConfig, NormalizedServer } from './types.ts';
import { validateConfig } from './validator.ts';

/**
 * Default SSH configuration
 */
const DEFAULT_SSH_CONFIG = {
  user: 'root',
  port: 22,
  keys: [] as string[],
  password: undefined,
} as const;

/**
 * Load and parse a YAML configuration file
 */
export async function loadConfig(filePath: string): Promise<DeployConfig> {
  try {
    const file = Bun.file(filePath);
    const exists = await file.exists();

    if (!exists) {
      throw new Error(`Configuration file not found: ${filePath}`);
    }

    const content = await file.text();
    const parsed = parseYAML(content);

    // Validate the configuration
    validateConfig(parsed);

    return parsed;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to load config from ${filePath}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Normalize servers configuration into a flat array
 */
function normalizeServers(servers: DeployConfig['servers']): NormalizedServer[] {
  // Simple array of hosts
  if (Array.isArray(servers)) {
    return servers.map(host => ({ host }));
  }

  // Role-based configuration
  const normalized: NormalizedServer[] = [];
  for (const [role, config] of Object.entries(servers)) {
    // Handle both array notation: web: [host1, host2]
    if (Array.isArray(config)) {
      normalized.push(...config.map(host => ({ host, role })));
    }
    // And object notation: web: { hosts: [host1, host2] }
    else if (config.hosts) {
      normalized.push(...config.hosts.map(host => ({ host, role })));
    }
  }

  return normalized;
}

/**
 * Resolve configuration with defaults
 */
export function resolveConfig(config: DeployConfig): ResolvedConfig {
  const ssh = {
    ...DEFAULT_SSH_CONFIG,
    ...config.ssh,
  };

  const normalizedServers = normalizeServers(config.servers);

  return {
    ...config,
    ssh,
    normalizedServers,
  };
}

/**
 * Load, parse, and resolve configuration from a file
 */
export async function loadAndResolveConfig(filePath: string): Promise<ResolvedConfig> {
  const config = await loadConfig(filePath);
  return resolveConfig(config);
}
