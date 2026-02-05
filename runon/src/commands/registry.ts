/**
 * Registry commands - for Docker registry operations
 * Pure command builders, no execution
 */

import { Base, type Command } from './base.ts';
import type { ResolvedConfig, RegistryConfig } from '../config/types.ts';

export class Registry extends Base {
  /**
   * Login to Docker registry
   * Note: Password should be passed via stdin for security
   */
  login(registryConfig?: RegistryConfig): Command {
    const registry = registryConfig || this.config.registry;
    if (!registry?.username) {
      return [];
    }

    const args: Command = ['login', '-u', registry.username, '--password-stdin'];
    if (registry.server) {
      args.push(registry.server);
    }

    return this.docker(...args);
  }

  /**
   * Logout from Docker registry
   */
  logout(registryConfig?: RegistryConfig): Command {
    const registry = registryConfig || this.config.registry;
    const server = registry?.server || '';
    return this.docker('logout', server);
  }

  /**
   * Pull an image
   */
  pull(image?: string): Command {
    return this.docker('pull', image || this.config.image);
  }

  /**
   * Push an image
   */
  push(image?: string): Command {
    return this.docker('push', image || this.config.image);
  }

  /**
   * Tag an image
   */
  tag(source: string, target: string): Command {
    return this.docker('tag', source, target);
  }
}
