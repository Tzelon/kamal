/**
 * Docker commands - for general Docker operations
 * Pure command builders, no execution
 */

import { Base, type Command } from './base.ts';

export class Docker extends Base {
  /**
   * Check if Docker is installed
   */
  installed(): Command {
    return this.docker('--version');
  }

  /**
   * Create a network
   */
  createNetwork(name: string, driver?: string): Command {
    if (driver) {
      return this.docker('network', 'create', '--driver', driver, name);
    }
    return this.docker('network', 'create', name);
  }

  /**
   * Check if network exists
   */
  networkExists(name: string): Command {
    return ['docker', 'network', 'inspect', name, '>', '/dev/null', '2>&1'];
  }

  /**
   * Ensure network exists (create if not)
   */
  ensureNetwork(name: string): Command {
    return this.any(
      this.networkExists(name),
      this.createNetwork(name)
    );
  }

  /**
   * List containers
   */
  listContainers(options?: {
    all?: boolean;
    filter?: Record<string, string>;
    format?: string;
  }): Command {
    const args: Command = ['ps'];
    if (options?.all) {
      args.push('-a');
    }
    if (options?.filter) {
      args.push(...this.argumentize('--filter', options.filter));
    }
    args.push('--format', options?.format || '{{json .}}');
    return this.docker(...args);
  }

  /**
   * Prune unused images
   */
  pruneImages(options?: { all?: boolean; filter?: string }): Command {
    const args: Command = ['image', 'prune', '-f'];
    if (options?.all) {
      args.push('-a');
    }
    if (options?.filter) {
      args.push('--filter', options.filter);
    }
    return this.docker(...args);
  }

  /**
   * Prune stopped containers
   */
  pruneContainers(): Command {
    return this.docker('container', 'prune', '-f');
  }

  /**
   * Get system info
   */
  info(): Command {
    return this.docker('info');
  }

  /**
   * Get Docker version
   */
  version(): Command {
    return this.docker('version');
  }
}
