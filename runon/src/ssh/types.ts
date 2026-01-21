/**
 * SSH connection types and interfaces
 */

export interface SSHConnectionConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string | Buffer;
  privateKeyPath?: string;
}

export interface SSHCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal?: string;
}

export interface SSHConnection {
  connect(): Promise<void>;
  exec(command: string): Promise<SSHCommandResult>;
  disconnect(): void;
  isConnected(): boolean;
}
