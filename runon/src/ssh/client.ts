import { Client, type ClientChannel } from 'ssh2';
import type { SSHConnection, SSHConnectionConfig, SSHCommandResult } from './types.ts';

export class SSHClient implements SSHConnection {
  private client: Client;
  private connected: boolean = false;
  private config: SSHConnectionConfig;

  constructor(config: SSHConnectionConfig) {
    this.config = config;
    this.client = new Client();
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('SSH connection timeout after 30 seconds'));
      }, 30000);

      this.client
        .on('ready', () => {
          clearTimeout(timeout);
          this.connected = true;
          resolve();
        })
        .on('error', (err) => {
          clearTimeout(timeout);
          reject(new Error(`SSH connection error: ${err.message}`));
        })
        .connect({
          host: this.config.host,
          port: this.config.port,
          username: this.config.username,
          password: this.config.password,
          privateKey: this.config.privateKey,
          readyTimeout: 30000,
        });
    });
  }

  async exec(command: string): Promise<SSHCommandResult> {
    if (!this.connected) {
      throw new Error('SSH client is not connected. Call connect() first.');
    }

    return new Promise((resolve, reject) => {
      this.client.exec(command, (err, channel: ClientChannel) => {
        if (err) {
          reject(new Error(`Failed to execute command: ${err.message}`));
          return;
        }

        let stdout = '';
        let stderr = '';
        let exitCode = 0;
        let signal: string | undefined;

        channel
          .on('data', (data: Buffer) => {
            stdout += data.toString();
          })
          .stderr.on('data', (data: Buffer) => {
            stderr += data.toString();
          });

        channel.on('close', (code?: number, sig?: string) => {
          exitCode = code ?? 0;
          signal = sig;
          resolve({ stdout, stderr, exitCode, signal });
        });

        channel.on('error', (err: Error) => {
          reject(new Error(`Command execution error: ${err.message}`));
        });
      });
    });
  }

  disconnect(): void {
    if (this.connected) {
      this.client.end();
      this.connected = false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }
}

/**
 * Create an SSH client with the given configuration
 */
export function createSSHClient(config: SSHConnectionConfig): SSHConnection {
  return new SSHClient(config);
}
