/**
 * App commands - for managing application containers
 * Pure command builders, no execution
 */

import { Base, type Command } from './base.ts';
import type { ResolvedConfig } from '../config/types.ts';

export interface RunOptions {
  version?: string;
  hostname?: string;
}

export class App extends Base {
  private role?: string;
  private host?: string;

  constructor(config: ResolvedConfig, options?: { role?: string; host?: string }) {
    super(config);
    this.role = options?.role;
    this.host = options?.host;
  }

  /**
   * Get container name for this service
   */
  get containerName(): string {
    if (this.role) {
      return `${this.config.service}-${this.role}`;
    }
    return this.config.service;
  }

  /**
   * Run the application container
   */
  run(options?: RunOptions): Command {
    const args: Command = [
      '--detach',
      '--restart', 'unless-stopped',
      '--name', this.containerName,
    ];

    // Hostname
    if (options?.hostname) {
      args.push('--hostname', options.hostname);
    }

    // Built-in env vars
    args.push('--env', `RUNON_CONTAINER_NAME="${this.containerName}"`);
    if (options?.version) {
      args.push('--env', `RUNON_VERSION="${options.version}"`);
    }
    if (this.host) {
      args.push('--env', `RUNON_HOST="${this.host}"`);
    }

    // User env vars
    if (this.config.env) {
      for (const [key, value] of Object.entries(this.config.env)) {
        args.push('--env', `${key}=${this.escape(value)}`);
      }
    }

    // Labels
    args.push('--label', `service=${this.config.service}`);
    if (this.role) {
      args.push('--label', `role=${this.role}`);
    }
    args.push('--label', `deployed_at=${new Date().toISOString()}`);

    // Image
    args.push(this.config.image);

    return this.docker('run', ...args);
  }

  /**
   * Start a stopped container
   */
  start(): Command {
    return this.docker('start', this.containerName);
  }

  /**
   * Stop the container
   */
  stop(timeout?: number): Command {
    if (timeout !== undefined) {
      return this.docker('stop', '-t', timeout, this.containerName);
    }
    return this.docker('stop', this.containerName);
  }

  /**
   * Remove the container
   */
  remove(force?: boolean): Command {
    if (force) {
      return this.docker('rm', '-f', this.containerName);
    }
    return this.docker('rm', this.containerName);
  }

  /**
   * Get container info
   */
  info(): Command {
    return this.docker('ps', ...this.containerFilterArgs());
  }

  /**
   * Get container ID
   */
  containerId(options?: { onlyRunning?: boolean }): Command {
    const args = ['container', 'ls'];
    if (!options?.onlyRunning) {
      args.push('--all');
    }
    args.push('--filter', `name=^${this.containerName}$`, '--quiet');
    return this.docker(...args);
  }

  /**
   * Check container health status
   */
  status(): Command {
    return this.docker(
      'inspect',
      '--format',
      "'{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}'",
      this.containerName
    );
  }

  /**
   * Get container logs
   */
  logs(options?: { lines?: number; since?: string; timestamps?: boolean }): Command {
    const args: Command = ['logs'];
    if (options?.lines !== undefined) {
      args.push('--tail', options.lines);
    }
    if (options?.since) {
      args.push('--since', options.since);
    }
    if (options?.timestamps) {
      args.push('-t');
    }
    args.push(this.containerName);
    return this.docker(...args);
  }

  /**
   * Rename container
   */
  rename(newName: string): Command {
    return this.docker('rename', this.containerName, newName);
  }

  /**
   * Check if container exists
   */
  exists(): Command {
    return ['docker', 'container', 'inspect', this.containerName, '>', '/dev/null', '2>&1'];
  }

  /**
   * Build filter args for container queries
   */
  private containerFilterArgs(): Command {
    const filters = [`label=service=${this.config.service}`];
    if (this.role) {
      filters.push(`label=role=${this.role}`);
    }
    return this.argumentize('--filter', filters);
  }
}
