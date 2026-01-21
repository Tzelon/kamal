/**
 * CLI Base class - shared functionality for all CLI commands
 */

import { loadAndResolveConfig } from '../config/index.ts';
import { createCommander, type Commander } from '../commander/index.ts';
import type { ResolvedConfig } from '../config/types.ts';
import { Base as CommandBase } from '../commands/index.ts';

export interface CLIOptions {
  config: string;
  key?: string;
  role?: string;
}

/**
 * Base class for CLI command handlers
 */
export abstract class CLIBase {
  protected config!: ResolvedConfig;
  protected commander!: Commander;

  /**
   * Initialize with config and commander
   */
  async initialize(options: CLIOptions): Promise<void> {
    this.config = await loadAndResolveConfig(options.config);
    this.commander = createCommander(this.config, { role: options.role });

    if (options.key) {
      await this.commander.loadPrivateKey(options.key);
    }
  }

  /**
   * Print server label with optional role
   */
  protected serverLabel(server: { host: string; role?: string }): string {
    return server.role ? `${server.host} (${server.role})` : server.host;
  }

  /**
   * Convert command to string for display
   */
  protected commandToString(cmd: string | unknown[]): string {
    if (typeof cmd === 'string') return cmd;
    return CommandBase.toString(cmd as string[]);
  }
}
