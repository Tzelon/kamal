/**
 * Deployment orchestrator
 * Handles the full deployment lifecycle for a service
 */

import type { ResolvedConfig, NormalizedServer } from '../config/types.ts';
import type { DeployOptions, ServerDeployResult, DeployStep, DeploymentResult } from './types.ts';
import { createSSHClient, type SSHClient } from '../ssh/client.ts';
import { createDockerExecutor, type DockerExecutor, generateContainerName } from '../docker/index.ts';

/**
 * Deploy to a single server
 */
async function deployToServer(
  config: ResolvedConfig,
  server: NormalizedServer,
  options: DeployOptions,
  sshOptions: { privateKey?: Buffer }
): Promise<ServerDeployResult> {
  const steps: DeployStep[] = [];
  let client: SSHClient | null = null;
  let docker: DockerExecutor | null = null;
  let containerId: string | undefined;

  const startTime = Date.now();

  const addStep = (name: string, success: boolean, output?: string, error?: string) => {
    steps.push({
      name,
      success,
      duration: Date.now() - startTime,
      output,
      error,
    });
  };

  try {
    // Step 1: Connect via SSH
    client = createSSHClient({
      host: server.host,
      port: config.ssh.port,
      username: config.ssh.user,
      privateKey: sshOptions.privateKey,
    });

    await client.connect();
    addStep('SSH Connect', true);

    docker = createDockerExecutor(client);

    // Step 2: Registry login (if configured)
    if (config.registry?.username && config.registry?.password) {
      const loginResult = await docker.login({
        server: config.registry.server,
        username: config.registry.username,
        password: config.registry.password,
      });

      if (!loginResult.success) {
        addStep('Registry Login', false, undefined, loginResult.error);
        throw new Error(`Registry login failed: ${loginResult.error}`);
      }
      addStep('Registry Login', true);
    }

    // Step 3: Pull image
    const pullResult = await docker.pull(config.image);
    if (!pullResult.success) {
      addStep('Pull Image', false, undefined, pullResult.error);
      throw new Error(`Image pull failed: ${pullResult.error}`);
    }
    addStep('Pull Image', true);

    // Step 4: Check for existing container
    const containerName = config.service;
    const oldContainerName = `${config.service}_old`;
    const containerExists = await docker.containerExists(containerName);

    // Step 5: Rename old container (if exists)
    if (containerExists) {
      // First try to stop the old_old container if it exists
      await docker.stopAndRemove(`${config.service}_old`);

      const renameResult = await docker.rename(containerName, oldContainerName);
      if (!renameResult.success) {
        // Try to force remove if rename fails
        await docker.stopAndRemove(containerName);
      }
      addStep('Rename Old Container', true);
    }

    // Step 6: Start new container
    const runResult = await docker.run({
      name: containerName,
      image: config.image,
      env: config.env,
      detach: true,
      restart: 'unless-stopped',
      labels: {
        'runon.service': config.service,
        'runon.deployed_at': new Date().toISOString(),
      },
    });

    if (!runResult.success) {
      // Rollback: rename old container back
      if (containerExists) {
        await docker.rename(oldContainerName, containerName);
      }
      addStep('Start Container', false, undefined, runResult.error);
      throw new Error(`Container start failed: ${runResult.error}`);
    }

    containerId = runResult.output;
    addStep('Start Container', true, containerId);

    // Step 7: Health check (if not skipped)
    if (!options.skipHealthCheck) {
      const timeout = options.healthCheckTimeout ?? 60000;
      const healthy = await docker.waitForHealthy(containerName, { timeout });

      if (!healthy) {
        // Check if container has no health check configured (returns null)
        const status = await docker.getHealthStatus(containerName);
        if (status === null) {
          // No health check configured, assume healthy
          addStep('Health Check', true, 'No health check configured');
        } else {
          // Rollback on unhealthy
          await docker.stopAndRemove(containerName);
          if (containerExists) {
            await docker.rename(oldContainerName, containerName);
          }
          addStep('Health Check', false, undefined, 'Container unhealthy');
          throw new Error('Container failed health check');
        }
      } else {
        addStep('Health Check', true, 'Container healthy');
      }
    }

    // Step 8: Cleanup old container (if not keeping)
    if (containerExists && !options.keepOldContainer) {
      await docker.stopAndRemove(oldContainerName);
      addStep('Cleanup', true);
    }

    return {
      server,
      success: true,
      containerId,
      steps,
    };
  } catch (error) {
    return {
      server,
      success: false,
      containerId,
      error: error instanceof Error ? error : new Error(String(error)),
      steps,
    };
  } finally {
    if (client) {
      client.disconnect();
    }
  }
}

/**
 * Deploy to all servers in the configuration
 */
export async function deploy(
  config: ResolvedConfig,
  options: DeployOptions = {}
): Promise<DeploymentResult> {
  const startTime = Date.now();

  // Filter servers by role if specified
  let servers = config.normalizedServers;
  if (options.role) {
    servers = servers.filter(s => s.role === options.role);
    if (servers.length === 0) {
      return {
        success: false,
        results: [],
        totalDuration: Date.now() - startTime,
      };
    }
  }

  // Load SSH key if specified
  let privateKey: Buffer | undefined;
  if (options.privateKeyPath) {
    const file = Bun.file(options.privateKeyPath);
    if (await file.exists()) {
      privateKey = Buffer.from(await file.text());
    }
  }

  // Deploy to all servers in parallel
  const results = await Promise.all(
    servers.map(server =>
      deployToServer(config, server, options, { privateKey })
    )
  );

  const success = results.every(r => r.success);

  return {
    success,
    results,
    totalDuration: Date.now() - startTime,
  };
}

/**
 * Stop the service on all servers
 */
export async function stop(
  config: ResolvedConfig,
  options: { role?: string; privateKeyPath?: string } = {}
): Promise<{ server: NormalizedServer; success: boolean; error?: Error }[]> {
  // Filter servers by role if specified
  let servers = config.normalizedServers;
  if (options.role) {
    servers = servers.filter(s => s.role === options.role);
  }

  // Load SSH key if specified
  let privateKey: Buffer | undefined;
  if (options.privateKeyPath) {
    const file = Bun.file(options.privateKeyPath);
    if (await file.exists()) {
      privateKey = Buffer.from(await file.text());
    }
  }

  const results = await Promise.all(
    servers.map(async server => {
      let client: SSHClient | null = null;
      try {
        client = createSSHClient({
          host: server.host,
          port: config.ssh.port,
          username: config.ssh.user,
          privateKey,
        });

        await client.connect();
        const docker = createDockerExecutor(client);

        const result = await docker.stopAndRemove(config.service);

        return {
          server,
          success: result.success,
        };
      } catch (error) {
        return {
          server,
          success: false,
          error: error instanceof Error ? error : new Error(String(error)),
        };
      } finally {
        if (client) {
          client.disconnect();
        }
      }
    })
  );

  return results;
}

/**
 * Get status of containers on all servers
 */
export async function status(
  config: ResolvedConfig,
  options: { role?: string; privateKeyPath?: string } = {}
): Promise<{
  server: NormalizedServer;
  containers: { id: string; name: string; status: string; image: string }[];
  error?: Error;
}[]> {
  // Filter servers by role if specified
  let servers = config.normalizedServers;
  if (options.role) {
    servers = servers.filter(s => s.role === options.role);
  }

  // Load SSH key if specified
  let privateKey: Buffer | undefined;
  if (options.privateKeyPath) {
    const file = Bun.file(options.privateKeyPath);
    if (await file.exists()) {
      privateKey = Buffer.from(await file.text());
    }
  }

  const results = await Promise.all(
    servers.map(async server => {
      let client: SSHClient | null = null;
      try {
        client = createSSHClient({
          host: server.host,
          port: config.ssh.port,
          username: config.ssh.user,
          privateKey,
        });

        await client.connect();
        const docker = createDockerExecutor(client);

        const containers = await docker.list({
          all: true,
          filter: { name: config.service },
        });

        return {
          server,
          containers: containers.map(c => ({
            id: c.id,
            name: c.name,
            status: c.status,
            image: c.image,
          })),
        };
      } catch (error) {
        return {
          server,
          containers: [],
          error: error instanceof Error ? error : new Error(String(error)),
        };
      } finally {
        if (client) {
          client.disconnect();
        }
      }
    })
  );

  return results;
}
