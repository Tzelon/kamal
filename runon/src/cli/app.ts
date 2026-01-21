/**
 * CLI App commands - deploy, stop, start, status
 */

import { CLIBase, type CLIOptions } from './base.ts';
import { Base as CommandBase, type Command } from '../commands/index.ts';
import type { NormalizedServer } from '../config/types.ts';

interface DeployOptions extends CLIOptions {
  skipHealthCheck?: boolean;
  healthTimeout?: number;
}

interface DeployStepResult {
  name: string;
  success: boolean;
  output?: string;
  error?: string;
}

interface ServerDeployResult {
  server: NormalizedServer;
  success: boolean;
  steps: DeployStepResult[];
  error?: Error;
}

/**
 * App CLI handler
 */
export class AppCLI extends CLIBase {
  /**
   * Deploy to all servers
   */
  async deploy(options: DeployOptions): Promise<void> {
    await this.initialize(options);

    console.log(`\n🚀 Deploying from config: ${options.config}\n`);
    console.log(`Service: ${this.config.service}`);
    console.log(`Image: ${this.config.image}`);
    console.log(`Servers: ${this.commander.hosts.length}`);
    console.log('');

    const startTime = Date.now();
    const results: ServerDeployResult[] = [];

    // Deploy to all servers in parallel
    await Promise.all(
      this.commander.hosts.map(async server => {
        const result = await this.deployToServer(server, options);
        results.push(result);
      })
    );

    // Print results
    for (const result of results) {
      const label = this.serverLabel(result.server);

      if (result.success) {
        console.log(`✅ ${label}: Deployed successfully`);
        for (const step of result.steps) {
          console.log(`   - ${step.name}: ${step.success ? '✓' : '✗'}`);
        }
      } else {
        console.log(`❌ ${label}: ${result.error?.message || 'Deployment failed'}`);
        for (const step of result.steps) {
          const mark = step.success ? '✓' : '✗';
          console.log(`   - ${step.name}: ${mark}${step.error ? ` (${step.error})` : ''}`);
        }
      }
    }

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n⏱️  Total time: ${totalTime}s`);

    const failedCount = results.filter(r => !r.success).length;
    if (failedCount > 0) {
      console.log(`\n⚠️  ${failedCount} of ${results.length} deployments failed`);
      process.exit(1);
    } else {
      console.log(`\n✨ All ${results.length} deployments successful`);
    }
  }

  /**
   * Deploy to a single server
   */
  private async deployToServer(
    server: NormalizedServer,
    options: DeployOptions
  ): Promise<ServerDeployResult> {
    const steps: DeployStepResult[] = [];
    const app = this.commander.app({ role: server.role, host: server.host });
    const registry = this.commander.registry();

    const addStep = (name: string, success: boolean, output?: string, error?: string) => {
      steps.push({ name, success, output, error });
    };

    try {
      // Step 1: Registry login (if configured)
      if (this.config.registry?.username && this.config.registry?.password) {
        const loginCmd = registry.login();
        const result = await this.commander.executeWithStdin(
          server,
          loginCmd,
          this.config.registry.password
        );
        if (result.exitCode !== 0) {
          addStep('Registry Login', false, undefined, result.stderr);
          throw new Error(`Registry login failed: ${result.stderr}`);
        }
        addStep('Registry Login', true);
      }

      // Step 2: Pull image
      const pullCmd = registry.pull();
      const pullResult = await this.commander.executeOn(server, pullCmd);
      if (pullResult.exitCode !== 0) {
        addStep('Pull Image', false, undefined, pullResult.stderr);
        throw new Error(`Image pull failed: ${pullResult.stderr}`);
      }
      addStep('Pull Image', true);

      // Step 3: Check for existing container and rename
      const existsCmd = app.exists();
      const existsResult = await this.commander.executeOn(server, CommandBase.toString(existsCmd));
      const containerExists = existsResult.exitCode === 0;

      if (containerExists) {
        // Stop and rename old container
        const oldName = `${app.containerName}_old`;

        // Remove old_old if exists
        await this.commander.executeOn(server, `docker rm -f ${oldName} 2>/dev/null || true`);

        // Stop current container
        const stopResult = await this.commander.executeOn(server, app.stop());
        if (stopResult.exitCode !== 0) {
          // Container might not be running, continue
        }

        // Rename current to old
        const renameCmd = `docker rename ${app.containerName} ${oldName}`;
        await this.commander.executeOn(server, renameCmd);

        addStep('Rename Old Container', true);
      }

      // Step 4: Run new container
      const runCmd = app.run({ version: Date.now().toString() });
      const runResult = await this.commander.executeOn(server, runCmd);
      if (runResult.exitCode !== 0) {
        // Rollback: rename old container back
        if (containerExists) {
          const oldName = `${app.containerName}_old`;
          await this.commander.executeOn(server, `docker rename ${oldName} ${app.containerName}`);
        }
        addStep('Start Container', false, undefined, runResult.stderr);
        throw new Error(`Container start failed: ${runResult.stderr}`);
      }
      addStep('Start Container', true, runResult.stdout.trim());

      // Step 5: Health check (if not skipped)
      if (!options.skipHealthCheck) {
        const timeout = (options.healthTimeout || 60) * 1000;
        const healthy = await this.waitForHealthy(server, app.containerName, timeout);

        if (!healthy.success) {
          // Check if no health check configured
          if (healthy.noHealthCheck) {
            addStep('Health Check', true, 'No health check configured');
          } else {
            // Rollback
            await this.commander.executeOn(server, `docker rm -f ${app.containerName}`);
            if (containerExists) {
              const oldName = `${app.containerName}_old`;
              await this.commander.executeOn(server, `docker rename ${oldName} ${app.containerName}`);
              await this.commander.executeOn(server, `docker start ${app.containerName}`);
            }
            addStep('Health Check', false, undefined, 'Container unhealthy');
            throw new Error('Container failed health check');
          }
        } else {
          addStep('Health Check', true, 'Container healthy');
        }
      }

      // Step 6: Cleanup old container
      if (containerExists) {
        const oldName = `${app.containerName}_old`;
        await this.commander.executeOn(server, `docker rm -f ${oldName} 2>/dev/null || true`);
        addStep('Cleanup', true);
      }

      return { server, success: true, steps };
    } catch (error) {
      return {
        server,
        success: false,
        steps,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  /**
   * Wait for container to become healthy
   */
  private async waitForHealthy(
    server: NormalizedServer,
    containerName: string,
    timeout: number
  ): Promise<{ success: boolean; noHealthCheck?: boolean }> {
    const startTime = Date.now();
    const interval = 2000;

    while (Date.now() - startTime < timeout) {
      const statusCmd = `docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}no-health-check{{end}}' ${containerName}`;
      const result = await this.commander.executeOn(server, statusCmd);

      if (result.exitCode === 0) {
        const status = result.stdout.trim();
        if (status === 'healthy') {
          return { success: true };
        }
        if (status === 'unhealthy') {
          return { success: false };
        }
        if (status === 'no-health-check') {
          return { success: true, noHealthCheck: true };
        }
      }

      await new Promise(resolve => setTimeout(resolve, interval));
    }

    return { success: false };
  }

  /**
   * Stop service on all servers
   */
  async stop(options: CLIOptions): Promise<void> {
    await this.initialize(options);

    console.log(`\n🛑 Stopping service from config: ${options.config}\n`);

    const results = await Promise.all(
      this.commander.hosts.map(async server => {
        const app = this.commander.app({ role: server.role, host: server.host });
        const result = await this.commander.executeOn(server, app.stop());

        // Also remove
        if (result.exitCode === 0 || result.exitCode !== 0) {
          await this.commander.executeOn(server, app.remove(true));
        }

        return { server, success: result.exitCode === 0 || result.stderr.includes('No such container') };
      })
    );

    for (const result of results) {
      const label = this.serverLabel(result.server);
      if (result.success) {
        console.log(`✅ ${label}: Stopped`);
      } else {
        console.log(`❌ ${label}: Failed to stop`);
      }
    }

    const failedCount = results.filter(r => !r.success).length;
    if (failedCount > 0) {
      console.log(`\n⚠️  ${failedCount} of ${results.length} stops failed`);
      process.exit(1);
    } else {
      console.log(`\n✨ Service stopped on all ${results.length} servers`);
    }
  }

  /**
   * Get status on all servers
   */
  async status(options: CLIOptions): Promise<void> {
    await this.initialize(options);

    console.log(`\n📊 Checking status from config: ${options.config}\n`);

    for (const server of this.commander.hosts) {
      const label = this.serverLabel(server);
      const docker = this.commander.docker();
      const listCmd = docker.listContainers({
        all: true,
        filter: { name: this.config.service },
      });

      const result = await this.commander.executeOn(server, listCmd);

      if (result.error) {
        console.log(`❌ ${label}: ${result.error.message}`);
        continue;
      }

      console.log(`📦 ${label}:`);

      if (!result.stdout.trim()) {
        console.log('   No containers found');
        continue;
      }

      // Parse JSON lines
      const lines = result.stdout.trim().split('\n');
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          console.log(`   - ${data.Names}: ${data.Status}`);
          console.log(`     Image: ${data.Image}`);
        } catch {
          // Skip malformed lines
        }
      }
    }

    console.log('');
  }
}
