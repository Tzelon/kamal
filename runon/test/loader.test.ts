import { describe, test, expect } from 'bun:test';
import { loadConfig, loadAndResolveConfig } from '../src/config/index.ts';
import { join } from 'path';

const FIXTURES_DIR = join(import.meta.dir, 'fixtures');

describe('Config Loader', () => {
  test('loads valid YAML file', async () => {
    const configPath = join(FIXTURES_DIR, 'simple.yml');
    const config = await loadConfig(configPath);

    expect(config.service).toBe('test-app');
    expect(config.image).toBe('test/app');
    expect(config.servers).toEqual(['192.168.1.10']);
  });

  test('throws error for non-existent file', async () => {
    const configPath = join(FIXTURES_DIR, 'nonexistent.yml');

    await expect(loadConfig(configPath)).rejects.toThrow('Configuration file not found');
  });

  test('loads and resolves config with defaults', async () => {
    const configPath = join(FIXTURES_DIR, 'simple.yml');
    const resolved = await loadAndResolveConfig(configPath);

    expect(resolved.service).toBe('test-app');
    expect(resolved.ssh.user).toBe('root');
    expect(resolved.ssh.port).toBe(22);
    expect(resolved.normalizedServers).toEqual([{ host: '192.168.1.10' }]);
  });
});
