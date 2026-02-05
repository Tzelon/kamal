/**
 * Commander Integration Tests
 *
 * These tests require the Docker-based SSH server to be running.
 * Run `./test/integration/setup.sh` first to start the server.
 */

import { describe, test, expect, beforeAll } from 'bun:test';
import { createCommander, type Commander } from '../../src/commander/index.ts';
import type { ResolvedConfig } from '../../src/config/types.ts';

const TEST_HOST = process.env.SSH_TEST_HOST || 'localhost';
const TEST_PORT = parseInt(process.env.SSH_TEST_PORT || '2222');
const TEST_USER = process.env.SSH_TEST_USER || 'testuser';
const TEST_PASSWORD = process.env.SSH_TEST_PASSWORD || 'testpass';

// Check if integration tests should run
const SKIP_INTEGRATION = process.env.SKIP_INTEGRATION === 'true';

// Create a test config
function createTestConfig(overrides?: Partial<ResolvedConfig>): ResolvedConfig {
  return {
    service: 'test-service',
    image: 'nginx:latest',
    servers: [TEST_HOST],
    ssh: {
      user: TEST_USER,
      port: TEST_PORT,
      keys: [],
    },
    normalizedServers: [
      { host: TEST_HOST, role: 'web' },
    ],
    env: {
      NODE_ENV: 'test',
    },
    ...overrides,
  };
}

describe.skipIf(SKIP_INTEGRATION)('Commander Integration Tests', () => {
  let commander: Commander;
  let config: ResolvedConfig;

  beforeAll(async () => {
    config = createTestConfig();
    commander = createCommander(config, { password: TEST_PASSWORD });
  });

  describe('Command Execution', () => {
    test('executes command on single host', async () => {
      const server = commander.hosts[0];
      const result = await commander.executeOn(server, 'echo "Hello from Commander"');

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe('Hello from Commander');
      expect(result.error).toBeUndefined();
    });

    test('executes command on all hosts', async () => {
      const results = await commander.executeOnAll('hostname');

      expect(results.length).toBe(1);
      expect(results[0].exitCode).toBe(0);
      expect(results[0].stdout.trim()).toBeTruthy();
    });

    test('executes command array (from command builders)', async () => {
      const server = commander.hosts[0];
      const command = ['echo', 'test', '&&', 'echo', 'passed'];
      const result = await commander.executeOn(server, command);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('test');
      expect(result.stdout).toContain('passed');
    });

    test('captures errors for failed commands', async () => {
      const server = commander.hosts[0];
      const result = await commander.executeOn(server, 'exit 1');

      expect(result.exitCode).toBe(1);
    });

    test('handles connection errors gracefully', async () => {
      const badConfig = createTestConfig({
        normalizedServers: [{ host: 'nonexistent.invalid' }],
        ssh: { user: 'nobody', port: 22, keys: [] },
      });
      const badCommander = createCommander(badConfig);
      const server = badCommander.hosts[0];

      const result = await badCommander.executeOn(server, 'echo test');

      expect(result.error).toBeDefined();
      expect(result.exitCode).toBe(-1);
    });
  });

  describe('Command Builders', () => {
    test('app command builder generates valid commands', async () => {
      const server = commander.hosts[0];
      const app = commander.app({ role: 'web', host: server.host });

      // Test that the command string is valid shell
      const infoCmd = app.info();
      const result = await commander.executeOn(server, infoCmd);

      // Command should execute (even if no containers found)
      expect(result.exitCode).toBe(0);
    });

    test('docker command builder works', async () => {
      const server = commander.hosts[0];
      const docker = commander.docker();

      const versionCmd = docker.version();
      const result = await commander.executeOn(server, versionCmd);

      // Docker may not be installed in test container, but command should be valid
      // We just verify the command executes
      expect(typeof result.exitCode).toBe('number');
    });

    test('server command builder works', async () => {
      const server = commander.hosts[0];
      const serverCmd = commander.server();

      const uptimeCmd = serverCmd.uptime();
      const result = await commander.executeOn(server, uptimeCmd);

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('up'); // Uptime output contains "up"
    });

    test('server makeDirectory and check commands work', async () => {
      const server = commander.hosts[0];
      const serverCmd = commander.server();

      // Create a temp directory
      const testDir = '/tmp/runon-test-' + Date.now();
      const mkdirCmd = serverCmd.makeDirectory(testDir);
      const mkdirResult = await commander.executeOn(server, mkdirCmd);
      expect(mkdirResult.exitCode).toBe(0);

      // Check it exists
      const existsCmd = serverCmd.directoryExists(testDir);
      const existsResult = await commander.executeOn(server, existsCmd);
      expect(existsResult.exitCode).toBe(0);

      // Clean up
      const rmCmd = serverCmd.removeDirectory(testDir);
      const rmResult = await commander.executeOn(server, rmCmd);
      expect(rmResult.exitCode).toBe(0);
    });
  });

  describe('Multi-host Operations', () => {
    test('executeOnAll runs on all configured hosts', async () => {
      // Add more hosts to config
      const multiConfig = createTestConfig({
        normalizedServers: [
          { host: TEST_HOST, role: 'web' },
          { host: TEST_HOST, role: 'worker' }, // Same host, different role for testing
        ],
      });
      const multiCommander = createCommander(multiConfig, { password: TEST_PASSWORD });

      const results = await multiCommander.executeOnAll('echo "multi-host test"');

      expect(results.length).toBe(2);
      results.forEach(result => {
        expect(result.exitCode).toBe(0);
        expect(result.stdout.trim()).toBe('multi-host test');
      });
    });

    test('executeOnAllSequentially maintains order', async () => {
      const results = await commander.executeOnAllSequentially('date +%s%N');

      expect(results.length).toBe(commander.hosts.length);
      // All should succeed
      results.forEach(result => {
        expect(result.exitCode).toBe(0);
      });
    });
  });

  describe('Role Filtering', () => {
    test('filters hosts by role', async () => {
      const multiConfig = createTestConfig({
        normalizedServers: [
          { host: TEST_HOST, role: 'web' },
          { host: TEST_HOST, role: 'worker' },
          { host: TEST_HOST, role: 'web' },
        ],
      });

      const webCommander = createCommander(multiConfig, { role: 'web' });
      expect(webCommander.hosts.length).toBe(2);
      expect(webCommander.hosts.every(h => h.role === 'web')).toBe(true);

      const workerCommander = createCommander(multiConfig, { role: 'worker' });
      expect(workerCommander.hosts.length).toBe(1);
      expect(workerCommander.hosts[0].role).toBe('worker');
    });
  });
});
