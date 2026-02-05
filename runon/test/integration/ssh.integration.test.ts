/**
 * SSH Integration Tests
 *
 * These tests require the Docker-based SSH server to be running.
 * Run `./test/integration/setup.sh` first to start the server.
 */

import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { createSSHClient, type SSHClient } from '../../src/ssh/client.ts';
import path from 'path';

const TEST_HOST = process.env.SSH_TEST_HOST || 'localhost';
const TEST_PORT = parseInt(process.env.SSH_TEST_PORT || '2222');
const TEST_USER = process.env.SSH_TEST_USER || 'testuser';
const TEST_PASSWORD = process.env.SSH_TEST_PASSWORD || 'testpass';
const TEST_KEY_PATH = process.env.SSH_TEST_KEY || path.join(__dirname, 'keys', 'id_rsa');

// Check if integration tests should run
const SKIP_INTEGRATION = process.env.SKIP_INTEGRATION === 'true';

describe.skipIf(SKIP_INTEGRATION)('SSH Integration Tests', () => {
  let privateKey: Buffer | undefined;

  beforeAll(async () => {
    // Load private key
    const keyFile = Bun.file(TEST_KEY_PATH);
    if (await keyFile.exists()) {
      privateKey = Buffer.from(await keyFile.text());
    }
  });

  describe('Connection', () => {
    test('connects with password authentication', async () => {
      const client = createSSHClient({
        host: TEST_HOST,
        port: TEST_PORT,
        username: TEST_USER,
        password: TEST_PASSWORD,
      });

      await client.connect();
      expect(client).toBeDefined();
      client.disconnect();
    });

    test('connects with key authentication', async () => {
      if (!privateKey) {
        console.log('Skipping key auth test - no key found');
        return;
      }

      const client = createSSHClient({
        host: TEST_HOST,
        port: TEST_PORT,
        username: TEST_USER,
        privateKey,
      });

      await client.connect();
      expect(client).toBeDefined();
      client.disconnect();
    });

    test('fails with wrong password', async () => {
      const client = createSSHClient({
        host: TEST_HOST,
        port: TEST_PORT,
        username: TEST_USER,
        password: 'wrongpassword',
      });

      await expect(client.connect()).rejects.toThrow();
    });

    test('fails with wrong host', async () => {
      const client = createSSHClient({
        host: 'nonexistent.invalid',
        port: TEST_PORT,
        username: TEST_USER,
        password: TEST_PASSWORD,
      });

      await expect(client.connect()).rejects.toThrow();
    });
  });

  describe('Command Execution', () => {
    let client: SSHClient;

    beforeAll(async () => {
      client = createSSHClient({
        host: TEST_HOST,
        port: TEST_PORT,
        username: TEST_USER,
        password: TEST_PASSWORD,
      });
      await client.connect();
    });

    afterAll(() => {
      client?.disconnect();
    });

    test('executes simple command', async () => {
      const result = await client.exec('echo "Hello, World!"');

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe('Hello, World!');
      expect(result.stderr).toBe('');
    });

    test('captures exit code', async () => {
      const result = await client.exec('exit 42');

      expect(result.exitCode).toBe(42);
    });

    test('captures stderr', async () => {
      const result = await client.exec('echo "error message" >&2');

      expect(result.exitCode).toBe(0);
      expect(result.stderr.trim()).toBe('error message');
    });

    test('executes command with environment variables', async () => {
      const result = await client.exec('MY_VAR="test123" && echo $MY_VAR');

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe('test123');
    });

    test('executes multiline command', async () => {
      const result = await client.exec(`
        echo "line1"
        echo "line2"
        echo "line3"
      `);

      expect(result.exitCode).toBe(0);
      const lines = result.stdout.trim().split('\n');
      expect(lines).toEqual(['line1', 'line2', 'line3']);
    });

    test('handles command with special characters', async () => {
      const result = await client.exec('echo "Hello $USER! It\'s a test."');

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('Hello');
      expect(result.stdout).toContain('test');
    });

    test('executes command that produces large output', async () => {
      const result = await client.exec('for i in $(seq 1 1000); do echo "Line $i"; done');

      expect(result.exitCode).toBe(0);
      const lines = result.stdout.trim().split('\n');
      expect(lines.length).toBe(1000);
      expect(lines[0]).toBe('Line 1');
      expect(lines[999]).toBe('Line 1000');
    });

    test('executes command that fails', async () => {
      const result = await client.exec('nonexistent_command_xyz');

      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain('not found');
    });

    test('gets hostname', async () => {
      const result = await client.exec('hostname');

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBeTruthy();
    });

    test('gets current working directory', async () => {
      const result = await client.exec('pwd');

      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toMatch(/^\//); // Starts with /
    });
  });

  describe('Multiple Commands', () => {
    let client: SSHClient;

    beforeAll(async () => {
      client = createSSHClient({
        host: TEST_HOST,
        port: TEST_PORT,
        username: TEST_USER,
        password: TEST_PASSWORD,
      });
      await client.connect();
    });

    afterAll(() => {
      client?.disconnect();
    });

    test('executes multiple commands sequentially', async () => {
      const results = await Promise.all([
        client.exec('echo "first"'),
        client.exec('echo "second"'),
        client.exec('echo "third"'),
      ]);

      expect(results[0].stdout.trim()).toBe('first');
      expect(results[1].stdout.trim()).toBe('second');
      expect(results[2].stdout.trim()).toBe('third');
    });

    test('executes chained commands', async () => {
      const result = await client.exec('echo "a" && echo "b" && echo "c"');

      expect(result.exitCode).toBe(0);
      const lines = result.stdout.trim().split('\n');
      expect(lines).toEqual(['a', 'b', 'c']);
    });

    test('handles command chain with failure', async () => {
      const result = await client.exec('echo "start" && false && echo "never"');

      expect(result.exitCode).not.toBe(0);
      expect(result.stdout.trim()).toBe('start');
      expect(result.stdout).not.toContain('never');
    });
  });
});
