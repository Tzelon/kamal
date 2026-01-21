/**
 * Docker command builder
 * Generates Docker CLI commands for SSH execution
 */

import type { ContainerRunOptions, RegistryLoginOptions } from './types.ts';

/**
 * Shell-escape a string for safe command execution
 */
function shellEscape(str: string): string {
  if (!/[^a-zA-Z0-9_\-=:/.@]/.test(str)) {
    return str;
  }
  return `'${str.replace(/'/g, "'\\''")}'`;
}

/**
 * Build a docker pull command
 */
export function buildPullCommand(image: string): string {
  return `docker pull ${shellEscape(image)}`;
}

/**
 * Build a docker run command
 */
export function buildRunCommand(options: ContainerRunOptions): string {
  const args: string[] = ['docker', 'run'];

  // Detach mode
  if (options.detach !== false) {
    args.push('-d');
  }

  // Container name
  args.push('--name', shellEscape(options.name));

  // Environment variables
  if (options.env) {
    for (const [key, value] of Object.entries(options.env)) {
      args.push('-e', `${shellEscape(key)}=${shellEscape(value)}`);
    }
  }

  // Port mappings
  if (options.ports) {
    for (const port of options.ports) {
      args.push('-p', shellEscape(port));
    }
  }

  // Volume mounts
  if (options.volumes) {
    for (const volume of options.volumes) {
      args.push('-v', shellEscape(volume));
    }
  }

  // Labels
  if (options.labels) {
    for (const [key, value] of Object.entries(options.labels)) {
      args.push('--label', `${shellEscape(key)}=${shellEscape(value)}`);
    }
  }

  // Network
  if (options.network) {
    args.push('--network', shellEscape(options.network));
  }

  // Remove on exit
  if (options.rm) {
    args.push('--rm');
  }

  // Restart policy
  if (options.restart) {
    args.push('--restart', options.restart);
  }

  // Health check
  if (options.healthCheck) {
    args.push('--health-cmd', shellEscape(options.healthCheck.cmd));
    if (options.healthCheck.interval) {
      args.push('--health-interval', options.healthCheck.interval);
    }
    if (options.healthCheck.timeout) {
      args.push('--health-timeout', options.healthCheck.timeout);
    }
    if (options.healthCheck.retries !== undefined) {
      args.push('--health-retries', String(options.healthCheck.retries));
    }
    if (options.healthCheck.startPeriod) {
      args.push('--health-start-period', options.healthCheck.startPeriod);
    }
  }

  // Extra arguments
  if (options.extraArgs) {
    args.push(...options.extraArgs);
  }

  // Image (must be last)
  args.push(shellEscape(options.image));

  return args.join(' ');
}

/**
 * Build a docker stop command
 */
export function buildStopCommand(containerName: string, timeout?: number): string {
  const args = ['docker', 'stop'];
  if (timeout !== undefined) {
    args.push('-t', String(timeout));
  }
  args.push(shellEscape(containerName));
  return args.join(' ');
}

/**
 * Build a docker rm (remove) command
 */
export function buildRemoveCommand(containerName: string, force?: boolean): string {
  const args = ['docker', 'rm'];
  if (force) {
    args.push('-f');
  }
  args.push(shellEscape(containerName));
  return args.join(' ');
}

/**
 * Build a docker ps command to list containers
 */
export function buildListCommand(options?: {
  all?: boolean;
  filter?: Record<string, string>;
  format?: string;
}): string {
  const args = ['docker', 'ps'];

  if (options?.all) {
    args.push('-a');
  }

  if (options?.filter) {
    for (const [key, value] of Object.entries(options.filter)) {
      args.push('--filter', `${key}=${shellEscape(value)}`);
    }
  }

  // Default to JSON format for easier parsing
  const format = options?.format ?? '{{json .}}';
  args.push('--format', shellEscape(format));

  return args.join(' ');
}

/**
 * Build a docker inspect command
 */
export function buildInspectCommand(containerName: string, format?: string): string {
  const args = ['docker', 'inspect'];
  if (format) {
    args.push('--format', shellEscape(format));
  }
  args.push(shellEscape(containerName));
  return args.join(' ');
}

/**
 * Build a docker logs command
 */
export function buildLogsCommand(containerName: string, options?: {
  tail?: number;
  follow?: boolean;
  timestamps?: boolean;
  since?: string;
}): string {
  const args = ['docker', 'logs'];

  if (options?.tail !== undefined) {
    args.push('--tail', String(options.tail));
  }

  if (options?.follow) {
    args.push('-f');
  }

  if (options?.timestamps) {
    args.push('-t');
  }

  if (options?.since) {
    args.push('--since', shellEscape(options.since));
  }

  args.push(shellEscape(containerName));
  return args.join(' ');
}

/**
 * Build a docker login command
 * Note: Password is passed via stdin in actual execution for security
 */
export function buildLoginCommand(options: RegistryLoginOptions): string {
  const args = ['docker', 'login'];

  args.push('-u', shellEscape(options.username));
  args.push('--password-stdin');

  if (options.server) {
    args.push(shellEscape(options.server));
  }

  return args.join(' ');
}

/**
 * Build a docker network create command
 */
export function buildNetworkCreateCommand(name: string, driver?: string): string {
  const args = ['docker', 'network', 'create'];
  if (driver) {
    args.push('--driver', driver);
  }
  args.push(shellEscape(name));
  return args.join(' ');
}

/**
 * Build a docker network exists check command
 */
export function buildNetworkExistsCommand(name: string): string {
  return `docker network inspect ${shellEscape(name)} > /dev/null 2>&1`;
}

/**
 * Build a command to check if container exists
 */
export function buildContainerExistsCommand(name: string): string {
  return `docker container inspect ${shellEscape(name)} > /dev/null 2>&1`;
}

/**
 * Build a command to get container health status
 */
export function buildHealthCheckCommand(containerName: string): string {
  return `docker inspect --format='{{.State.Health.Status}}' ${shellEscape(containerName)}`;
}

/**
 * Build a docker image prune command
 */
export function buildImagePruneCommand(options?: {
  all?: boolean;
  filter?: string;
}): string {
  const args = ['docker', 'image', 'prune', '-f'];

  if (options?.all) {
    args.push('-a');
  }

  if (options?.filter) {
    args.push('--filter', shellEscape(options.filter));
  }

  return args.join(' ');
}

/**
 * Build a docker container prune command
 */
export function buildContainerPruneCommand(): string {
  return 'docker container prune -f';
}

/**
 * Build a command to rename a container
 */
export function buildRenameCommand(oldName: string, newName: string): string {
  return `docker rename ${shellEscape(oldName)} ${shellEscape(newName)}`;
}

/**
 * Generate a versioned container name
 * Format: service-name_timestamp
 */
export function generateContainerName(serviceName: string, version?: string): string {
  const timestamp = version ?? Date.now().toString();
  return `${serviceName}_${timestamp}`;
}
