/**
 * High-level SSH command executor
 * Integrates SSH client with deployment configuration
 */

import { createSSHClient } from './client.ts';
import type { SSHConnection, SSHConnectionConfig, SSHCommandResult } from './types.ts';
import type { ResolvedConfig, NormalizedServer } from '../config/index.ts';

/**
 * Execute a command on a single server
 */
export async function execOnServer(
  server: NormalizedServer,
  command: string,
  sshConfig: SSHConnectionConfig
): Promise<{ server: NormalizedServer; result: SSHCommandResult }> {
  const client = createSSHClient({
    ...sshConfig,
    host: server.host,
  });

  try {
    await client.connect();
    const result = await client.exec(command);
    return { server, result };
  } finally {
    client.disconnect();
  }
}

/**
 * Execute a command on multiple servers in parallel
 */
export async function execOnServers(
  servers: NormalizedServer[],
  command: string,
  sshConfig: Omit<SSHConnectionConfig, 'host'>
): Promise<Array<{ server: NormalizedServer; result: SSHCommandResult; error?: Error }>> {
  const promises = servers.map(async (server) => {
    try {
      const sshClientConfig: SSHConnectionConfig = {
        ...sshConfig,
        host: server.host,
      };
      const { result } = await execOnServer(server, command, sshClientConfig);
      return { server, result };
    } catch (error) {
      return {
        server,
        result: { stdout: '', stderr: '', exitCode: 1 },
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  });

  return Promise.all(promises);
}

/**
 * Execute a command using deployment configuration
 */
export async function execWithConfig(
  config: ResolvedConfig,
  command: string,
  options?: {
    role?: string;
    hosts?: string[];
    privateKeyPath?: string;
  }
): Promise<Array<{ server: NormalizedServer; result: SSHCommandResult; error?: Error }>> {
  // Filter servers by role or specific hosts
  let servers = config.normalizedServers;

  if (options?.role) {
    servers = servers.filter((s) => s.role === options.role);
  }

  if (options?.hosts) {
    servers = servers.filter((s) => options.hosts!.includes(s.host));
  }

  if (servers.length === 0) {
    throw new Error('No servers match the specified criteria');
  }

  // Load private key if path is provided
  let privateKey: Buffer | undefined;
  if (options?.privateKeyPath) {
    const file = Bun.file(options.privateKeyPath);
    const exists = await file.exists();
    if (!exists) {
      throw new Error(`SSH key file not found: ${options.privateKeyPath}`);
    }
    privateKey = Buffer.from(await file.text());
  }

  const sshConfig = {
    port: config.ssh.port,
    username: config.ssh.user,
    password: config.ssh.password,
    privateKey,
  };

  return execOnServers(servers, command, sshConfig);
}
