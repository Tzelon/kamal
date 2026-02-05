/**
 * Server commands - for server-level operations
 * Pure command builders, no execution
 */

import { Base, type Command } from './base.ts';

export class Server extends Base {
  /**
   * Create a directory
   */
  makeDirectory(path: string): Command {
    return ['mkdir', '-p', path];
  }

  /**
   * Remove a directory
   */
  removeDirectory(path: string): Command {
    return ['rm', '-rf', path];
  }

  /**
   * Remove a file
   */
  removeFile(path: string): Command {
    return ['rm', '-f', path];
  }

  /**
   * Check if a file exists
   */
  fileExists(path: string): Command {
    return ['test', '-f', path];
  }

  /**
   * Check if a directory exists
   */
  directoryExists(path: string): Command {
    return ['test', '-d', path];
  }

  /**
   * Get disk usage
   */
  diskUsage(path?: string): Command {
    return ['df', '-h', path || '/'];
  }

  /**
   * Get memory info
   */
  memoryInfo(): Command {
    return ['free', '-h'];
  }

  /**
   * Get uptime
   */
  uptime(): Command {
    return ['uptime'];
  }

  /**
   * Get hostname
   */
  hostname(): Command {
    return ['hostname'];
  }
}
