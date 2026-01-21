import { describe, test, expect } from 'bun:test';
import { resolveConfig, validateConfig, ConfigValidationError } from '../src/config/index.ts';
import type { DeployConfig } from '../src/config/index.ts';

describe('Config Validation', () => {
  test('validates valid minimal config', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: ['192.168.1.10'],
    };

    expect(() => validateConfig(config)).not.toThrow();
  });

  test('rejects config without service', () => {
    const config = {
      image: 'myorg/myapp',
      servers: ['192.168.1.10'],
    };

    expect(() => validateConfig(config)).toThrow(ConfigValidationError);
    expect(() => validateConfig(config)).toThrow('Service name is required');
  });

  test('rejects config without image', () => {
    const config = {
      service: 'myapp',
      servers: ['192.168.1.10'],
    };

    expect(() => validateConfig(config)).toThrow(ConfigValidationError);
    expect(() => validateConfig(config)).toThrow('Image name is required');
  });

  test('rejects config without servers', () => {
    const config = {
      service: 'myapp',
      image: 'myorg/myapp',
    };

    expect(() => validateConfig(config)).toThrow(ConfigValidationError);
    expect(() => validateConfig(config)).toThrow('Servers configuration is required');
  });

  test('rejects empty servers array', () => {
    const config = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: [],
    };

    expect(() => validateConfig(config)).toThrow(ConfigValidationError);
    expect(() => validateConfig(config)).toThrow('At least one server must be specified');
  });

  test('validates config with role-based servers', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: {
        web: ['192.168.1.10', '192.168.1.11'],
        workers: { hosts: ['192.168.1.20'] },
      },
    };

    expect(() => validateConfig(config)).not.toThrow();
  });
});

describe('Config Resolution', () => {
  test('applies default SSH config', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: ['192.168.1.10'],
    };

    const resolved = resolveConfig(config);

    expect(resolved.ssh.user).toBe('root');
    expect(resolved.ssh.port).toBe(22);
    expect(resolved.ssh.keys).toEqual([]);
  });

  test('merges custom SSH config with defaults', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: ['192.168.1.10'],
      ssh: {
        user: 'deploy',
        port: 2222,
      },
    };

    const resolved = resolveConfig(config);

    expect(resolved.ssh.user).toBe('deploy');
    expect(resolved.ssh.port).toBe(2222);
    expect(resolved.ssh.keys).toEqual([]);
  });

  test('normalizes simple server array', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: ['192.168.1.10', '192.168.1.11'],
    };

    const resolved = resolveConfig(config);

    expect(resolved.normalizedServers).toEqual([
      { host: '192.168.1.10' },
      { host: '192.168.1.11' },
    ]);
  });

  test('normalizes role-based servers with array notation', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: {
        web: ['192.168.1.10', '192.168.1.11'],
        workers: ['192.168.1.20'],
      },
    };

    const resolved = resolveConfig(config);

    expect(resolved.normalizedServers).toEqual([
      { host: '192.168.1.10', role: 'web' },
      { host: '192.168.1.11', role: 'web' },
      { host: '192.168.1.20', role: 'workers' },
    ]);
  });

  test('normalizes role-based servers with object notation', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: {
        web: { hosts: ['192.168.1.10', '192.168.1.11'] },
        workers: { hosts: ['192.168.1.20'] },
      },
    };

    const resolved = resolveConfig(config);

    expect(resolved.normalizedServers).toEqual([
      { host: '192.168.1.10', role: 'web' },
      { host: '192.168.1.11', role: 'web' },
      { host: '192.168.1.20', role: 'workers' },
    ]);
  });

  test('preserves all original config fields', () => {
    const config: DeployConfig = {
      service: 'myapp',
      image: 'myorg/myapp',
      servers: ['192.168.1.10'],
      env: {
        REDIS_URL: 'redis://localhost',
      },
      registry: {
        username: 'user',
        password: 'pass',
      },
      deploy_timeout: 5,
    };

    const resolved = resolveConfig(config);

    expect(resolved.service).toBe('myapp');
    expect(resolved.image).toBe('myorg/myapp');
    expect(resolved.env).toEqual({ REDIS_URL: 'redis://localhost' });
    expect(resolved.registry).toEqual({ username: 'user', password: 'pass' });
    expect(resolved.deploy_timeout).toBe(5);
  });
});
