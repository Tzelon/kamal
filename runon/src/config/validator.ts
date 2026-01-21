import type { DeployConfig } from './types.ts';

export class ConfigValidationError extends Error {
  constructor(
    message: string,
    public field?: string
  ) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

/**
 * Validate required fields in the configuration
 */
export function validateConfig(config: unknown): asserts config is DeployConfig {
  if (!config || typeof config !== 'object') {
    throw new ConfigValidationError('Configuration must be an object');
  }

  const cfg = config as Record<string, unknown>;

  // Required: service
  if (!cfg.service || typeof cfg.service !== 'string') {
    throw new ConfigValidationError(
      'Service name is required and must be a string',
      'service'
    );
  }

  if (cfg.service.trim() === '') {
    throw new ConfigValidationError('Service name cannot be empty', 'service');
  }

  // Required: image
  if (!cfg.image || typeof cfg.image !== 'string') {
    throw new ConfigValidationError(
      'Image name is required and must be a string',
      'image'
    );
  }

  if (cfg.image.trim() === '') {
    throw new ConfigValidationError('Image name cannot be empty', 'image');
  }

  // Required: servers
  if (!cfg.servers) {
    throw new ConfigValidationError('Servers configuration is required', 'servers');
  }

  // Validate servers format
  if (Array.isArray(cfg.servers)) {
    if (cfg.servers.length === 0) {
      throw new ConfigValidationError('At least one server must be specified', 'servers');
    }
    if (!cfg.servers.every(s => typeof s === 'string')) {
      throw new ConfigValidationError('Server entries must be strings', 'servers');
    }
  } else if (typeof cfg.servers === 'object') {
    const roles = Object.keys(cfg.servers);
    if (roles.length === 0) {
      throw new ConfigValidationError('At least one server role must be specified', 'servers');
    }
  } else {
    throw new ConfigValidationError(
      'Servers must be an array or object with roles',
      'servers'
    );
  }

  // Optional validations
  if (cfg.ssh && typeof cfg.ssh !== 'object') {
    throw new ConfigValidationError('SSH configuration must be an object', 'ssh');
  }

  if (cfg.env && typeof cfg.env !== 'object') {
    throw new ConfigValidationError('Environment configuration must be an object', 'env');
  }

  if (cfg.registry && typeof cfg.registry !== 'object') {
    throw new ConfigValidationError('Registry configuration must be an object', 'registry');
  }

  if (cfg.builder && typeof cfg.builder !== 'object') {
    throw new ConfigValidationError('Builder configuration must be an object', 'builder');
  }
}
