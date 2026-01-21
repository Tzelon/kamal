/**
 * Docker executor - runs Docker commands via SSH
 */

import type { SSHClient } from '../ssh/client.ts';
import type { ContainerRunOptions, RegistryLoginOptions, ContainerStatus, DockerCommandResult } from './types.ts';
import {
  buildPullCommand,
  buildRunCommand,
  buildStopCommand,
  buildRemoveCommand,
  buildListCommand,
  buildLogsCommand,
  buildLoginCommand,
  buildContainerExistsCommand,
  buildHealthCheckCommand,
  buildRenameCommand,
  buildNetworkExistsCommand,
  buildNetworkCreateCommand,
} from './commands.ts';

/**
 * Docker executor for a single SSH connection
 */
export class DockerExecutor {
  constructor(private client: SSHClient) {}

  /**
   * Pull a Docker image
   */
  async pull(image: string): Promise<DockerCommandResult> {
    const cmd = buildPullCommand(image);
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Run a container
   */
  async run(options: ContainerRunOptions): Promise<DockerCommandResult> {
    const cmd = buildRunCommand(options);
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout.trim(), // Container ID on success
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Stop a container
   */
  async stop(containerName: string, timeout?: number): Promise<DockerCommandResult> {
    const cmd = buildStopCommand(containerName, timeout);
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Remove a container
   */
  async remove(containerName: string, force?: boolean): Promise<DockerCommandResult> {
    const cmd = buildRemoveCommand(containerName, force);
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Stop and remove a container
   */
  async stopAndRemove(containerName: string, timeout?: number): Promise<DockerCommandResult> {
    const stopResult = await this.stop(containerName, timeout);
    if (!stopResult.success) {
      // Container might not be running, try to remove anyway
    }

    return this.remove(containerName, true);
  }

  /**
   * List containers
   */
  async list(options?: {
    all?: boolean;
    filter?: Record<string, string>;
  }): Promise<ContainerStatus[]> {
    const cmd = buildListCommand(options);
    const result = await this.client.exec(cmd);

    if (result.exitCode !== 0 || !result.stdout.trim()) {
      return [];
    }

    // Parse JSON lines output
    const containers: ContainerStatus[] = [];
    const lines = result.stdout.trim().split('\n');

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const data = JSON.parse(line);
        containers.push({
          id: data.ID || data.Id,
          name: data.Names,
          image: data.Image,
          status: data.Status,
          ports: data.Ports || '',
          created: data.CreatedAt || data.Created,
        });
      } catch {
        // Skip malformed lines
      }
    }

    return containers;
  }

  /**
   * Get container logs
   */
  async logs(containerName: string, options?: {
    tail?: number;
    timestamps?: boolean;
    since?: string;
  }): Promise<DockerCommandResult> {
    const cmd = buildLogsCommand(containerName, { ...options, follow: false });
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout + result.stderr, // Logs may go to stderr
      error: result.exitCode !== 0 && !result.stdout && !result.stderr ? 'Failed to get logs' : undefined,
    };
  }

  /**
   * Login to a Docker registry
   */
  async login(options: RegistryLoginOptions): Promise<DockerCommandResult> {
    const cmd = buildLoginCommand(options);
    // Pass password via echo to stdin
    const fullCmd = `echo ${this.shellEscape(options.password)} | ${cmd}`;
    const result = await this.client.exec(fullCmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Check if a container exists
   */
  async containerExists(name: string): Promise<boolean> {
    const cmd = buildContainerExistsCommand(name);
    const result = await this.client.exec(cmd);
    return result.exitCode === 0;
  }

  /**
   * Get container health status
   */
  async getHealthStatus(containerName: string): Promise<string | null> {
    const cmd = buildHealthCheckCommand(containerName);
    const result = await this.client.exec(cmd);

    if (result.exitCode !== 0) {
      return null;
    }

    return result.stdout.trim();
  }

  /**
   * Wait for container to become healthy
   */
  async waitForHealthy(
    containerName: string,
    options?: {
      timeout?: number; // ms
      interval?: number; // ms
    }
  ): Promise<boolean> {
    const timeout = options?.timeout ?? 60000; // 1 minute default
    const interval = options?.interval ?? 2000; // 2 seconds default
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const status = await this.getHealthStatus(containerName);

      if (status === 'healthy') {
        return true;
      }

      if (status === 'unhealthy') {
        return false;
      }

      // Wait before checking again
      await new Promise(resolve => setTimeout(resolve, interval));
    }

    return false;
  }

  /**
   * Rename a container
   */
  async rename(oldName: string, newName: string): Promise<DockerCommandResult> {
    const cmd = buildRenameCommand(oldName, newName);
    const result = await this.client.exec(cmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Ensure a Docker network exists
   */
  async ensureNetwork(name: string, driver?: string): Promise<DockerCommandResult> {
    const existsCmd = buildNetworkExistsCommand(name);
    const existsResult = await this.client.exec(existsCmd);

    if (existsResult.exitCode === 0) {
      return { success: true, output: 'Network already exists' };
    }

    const createCmd = buildNetworkCreateCommand(name, driver);
    const result = await this.client.exec(createCmd);

    return {
      success: result.exitCode === 0,
      output: result.stdout,
      error: result.exitCode !== 0 ? result.stderr : undefined,
    };
  }

  /**
   * Shell-escape a string (private helper)
   */
  private shellEscape(str: string): string {
    if (!/[^a-zA-Z0-9_\-=:/.@]/.test(str)) {
      return str;
    }
    return `'${str.replace(/'/g, "'\\''")}'`;
  }
}

/**
 * Create a Docker executor for an SSH client
 */
export function createDockerExecutor(client: SSHClient): DockerExecutor {
  return new DockerExecutor(client);
}
