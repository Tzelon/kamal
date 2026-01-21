/**
 * Configuration types for runon deployment
 * Inspired by Kamal's config structure but simplified for incremental development
 */

/**
 * SSH connection configuration
 */
export interface SSHConfig {
  user?: string;
  port?: number;
  keys?: string[];
  password?: string;
}

/**
 * Server configuration - can be simple array or roles-based object
 */
export type ServersConfig = string[] | Record<string, ServerRole>;

export interface ServerRole {
  hosts?: string[];
  // Direct array notation like: web: [host1, host2]
  // This is handled by the union type at ServersConfig level
}

/**
 * Docker registry configuration
 */
export interface RegistryConfig {
  server?: string;
  username?: string;
  password?: string;
}

/**
 * Builder configuration for Docker images
 */
export interface BuilderConfig {
  arch?: string;
  context?: string;
  dockerfile?: string;
}

/**
 * Environment variables configuration
 */
export type EnvConfig = Record<string, string>;

/**
 * Main deployment configuration
 */
export interface DeployConfig {
  /** Service name */
  service: string;

  /** Docker image name */
  image: string;

  /** Server configuration */
  servers: ServersConfig;

  /** SSH configuration (optional, defaults apply) */
  ssh?: SSHConfig;

  /** Environment variables (optional) */
  env?: EnvConfig;

  /** Docker registry configuration (optional) */
  registry?: RegistryConfig;

  /** Builder configuration (optional) */
  builder?: BuilderConfig;

  /** Deploy timeout in minutes (optional) */
  deploy_timeout?: number;
}

/**
 * Parsed and normalized server entry
 */
export interface NormalizedServer {
  host: string;
  role?: string;
}

/**
 * Fully resolved configuration with defaults applied
 */
export interface ResolvedConfig extends DeployConfig {
  ssh: Required<SSHConfig>;
  normalizedServers: NormalizedServer[];
}
