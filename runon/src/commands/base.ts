/**
 * Base command class - all commands extend this
 * Commands are pure builders that return command arrays, they don't execute anything
 */

import type { ResolvedConfig } from '../config/types.ts';

export type CommandArg = string | number | symbol | null | undefined;
export type Command = CommandArg[];

/**
 * Base class for all command builders
 */
export abstract class Base {
  constructor(protected config: ResolvedConfig) {}

  /**
   * Build a docker command
   */
  protected docker(...args: CommandArg[]): Command {
    return ['docker', ...args.filter(a => a != null)];
  }

  /**
   * Combine commands with a separator (&&, ||, |, etc.)
   */
  protected combine(commands: Command[], by: string = '&&'): Command {
    const result: Command = [];
    for (let i = 0; i < commands.length; i++) {
      result.push(...commands[i]);
      if (i < commands.length - 1) {
        result.push(by);
      }
    }
    return result;
  }

  /**
   * Chain commands with ;
   */
  protected chain(...commands: Command[]): Command {
    return this.combine(commands, ';');
  }

  /**
   * Pipe commands with |
   */
  protected pipe(...commands: Command[]): Command {
    return this.combine(commands, '|');
  }

  /**
   * Or commands with ||
   */
  protected any(...commands: Command[]): Command {
    return this.combine(commands, '||');
  }

  /**
   * Build argumentize style args: --filter key=value
   */
  protected argumentize(flag: string, values: string | string[] | Record<string, string>): Command {
    if (typeof values === 'string') {
      return [flag, values];
    }
    if (Array.isArray(values)) {
      const result: Command = [];
      for (const v of values) {
        result.push(flag, v);
      }
      return result;
    }
    // Object
    const result: Command = [];
    for (const [k, v] of Object.entries(values)) {
      result.push(flag, `${k}=${v}`);
    }
    return result;
  }

  /**
   * Shell escape a value
   */
  protected escape(str: string): string {
    if (!/[^a-zA-Z0-9_\-=:/.@]/.test(str)) {
      return str;
    }
    return `'${str.replace(/'/g, "'\\''")}'`;
  }

  /**
   * Convert command array to string
   */
  static toString(command: Command): string {
    return command
      .filter(a => a != null)
      .map(a => String(a))
      .join(' ');
  }
}
