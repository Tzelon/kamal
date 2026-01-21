/**
 * Commander - orchestrates command execution across hosts
 *
 * Similar to Kamal's Commander, this is a factory for command objects
 * and manages execution across multiple hosts via SSH.
 */

import type { ResolvedConfig, NormalizedServer } from '../config/types.ts';
import { App, Registry, Docker, Server, Base, type Command } from '../commands/index.ts';
import { createSSHClient, type SSHClient } from '../ssh/client.ts';

export interface ExecutionResult {
  server: NormalizedServer;
  stdout: string;
  stderr: string;
  exitCode: number;
  error?: Error;
}

export interface CommanderOptions {
  privateKeyPath?: string;
  password?: string;
  role?: string;
}

/**
 * Commander class - factory for command builders and execution orchestrator
 */
export class Commander {
  private config: ResolvedConfig;
  private privateKey?: Buffer;
  private password?: string;
  private specificRole?: string;

  constructor(config: ResolvedConfig, options?: CommanderOptions) {
    this.config = config;
    this.specificRole = options?.role;
    this.password = options?.password;
  }

  /**
   * Set SSH password
   */
  setPassword(password: string): void {
    this.password = password;
  }

  /**
   * Load SSH private key
   */
  async loadPrivateKey(keyPath: string): Promise<void> {
    const file = Bun.file(keyPath);
    if (await file.exists()) {
      this.privateKey = Buffer.from(await file.text());
    }
  }

  /**
   * Get filtered hosts based on role
   */
  get hosts(): NormalizedServer[] {
    if (this.specificRole) {
      return this.config.normalizedServers.filter(s => s.role === this.specificRole);
    }
    return this.config.normalizedServers;
  }

  /**
   * Get the primary host (first one)
   */
  get primaryHost(): NormalizedServer | undefined {
    return this.hosts[0];
  }

  // ==================
  // Command factories
  // ==================

  /**
   * Get App command builder
   */
  app(options?: { role?: string; host?: string }): App {
    return new App(this.config, options);
  }

  /**
   * Get Registry command builder
   */
  registry(): Registry {
    return new Registry(this.config);
  }

  /**
   * Get Docker command builder
   */
  docker(): Docker {
    return new Docker(this.config);
  }

  /**
   * Get Server command builder
   */
  server(): Server {
    return new Server(this.config);
  }

  // ==================
  // Execution methods
  // ==================

  /**
   * Execute a command on a single host
   */
  async executeOn(server: NormalizedServer, command: Command | string): Promise<ExecutionResult> {
    const cmdString = typeof command === 'string' ? command : Base.toString(command);
    let client: SSHClient | null = null;

    try {
      client = createSSHClient({
        host: server.host,
        port: this.config.ssh.port,
        username: this.config.ssh.user,
        privateKey: this.privateKey,
        password: this.password,
      });

      await client.connect();
      const result = await client.exec(cmdString);

      return {
        server,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      };
    } catch (error) {
      return {
        server,
        stdout: '',
        stderr: '',
        exitCode: -1,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    } finally {
      client?.disconnect();
    }
  }

  /**
   * Execute a command on all hosts in parallel
   */
  async executeOnAll(command: Command | string): Promise<ExecutionResult[]> {
    return Promise.all(
      this.hosts.map(server => this.executeOn(server, command))
    );
  }

  /**
   * Execute a command on all hosts sequentially
   */
  async executeOnAllSequentially(command: Command | string): Promise<ExecutionResult[]> {
    const results: ExecutionResult[] = [];
    for (const server of this.hosts) {
      results.push(await this.executeOn(server, command));
    }
    return results;
  }

  /**
   * Execute multiple commands on a single host
   */
  async executeCommandsOn(
    server: NormalizedServer,
    commands: (Command | string)[]
  ): Promise<ExecutionResult[]> {
    const results: ExecutionResult[] = [];
    for (const command of commands) {
      results.push(await this.executeOn(server, command));
    }
    return results;
  }

  /**
   * Execute with stdin (for registry login with password)
   */
  async executeWithStdin(
    server: NormalizedServer,
    command: Command | string,
    stdin: string
  ): Promise<ExecutionResult> {
    const cmdString = typeof command === 'string' ? command : Base.toString(command);
    // Prepend echo with password to stdin
    const fullCmd = `echo ${this.shellEscape(stdin)} | ${cmdString}`;
    return this.executeOn(server, fullCmd);
  }

  /**
   * Shell escape helper
   */
  private shellEscape(str: string): string {
    if (!/[^a-zA-Z0-9_\-=:/.@]/.test(str)) {
      return str;
    }
    return `'${str.replace(/'/g, "'\\''")}'`;
  }
}

/**
 * Create a new Commander instance
 */
export function createCommander(config: ResolvedConfig, options?: CommanderOptions): Commander {
  return new Commander(config, options);
}
