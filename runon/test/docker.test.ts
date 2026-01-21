import { describe, test, expect } from 'bun:test';
import {
  buildPullCommand,
  buildRunCommand,
  buildStopCommand,
  buildRemoveCommand,
  buildListCommand,
  buildLogsCommand,
  buildLoginCommand,
  buildContainerExistsCommand,
  buildHealthCheckCommand,
  buildRenameCommand,
  buildNetworkCreateCommand,
  buildNetworkExistsCommand,
  buildImagePruneCommand,
  generateContainerName,
} from '../src/docker/commands.ts';

describe('Docker command builders', () => {
  describe('buildPullCommand', () => {
    test('builds basic pull command', () => {
      expect(buildPullCommand('nginx:latest')).toBe('docker pull nginx:latest');
    });

    test('handles image with registry', () => {
      expect(buildPullCommand('ghcr.io/myorg/myapp:v1.0.0')).toBe(
        'docker pull ghcr.io/myorg/myapp:v1.0.0'
      );
    });
  });

  describe('buildRunCommand', () => {
    test('builds basic run command', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
      });
      expect(cmd).toBe('docker run -d --name myapp nginx:latest');
    });

    test('builds run command with environment variables', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        env: {
          NODE_ENV: 'production',
          PORT: '3000',
        },
      });
      expect(cmd).toContain('-e NODE_ENV=production');
      expect(cmd).toContain('-e PORT=3000');
    });

    test('builds run command with ports', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        ports: ['80:80', '443:443'],
      });
      expect(cmd).toContain('-p 80:80');
      expect(cmd).toContain('-p 443:443');
    });

    test('builds run command with volumes', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        volumes: ['/data:/app/data', '/logs:/app/logs'],
      });
      expect(cmd).toContain('-v /data:/app/data');
      expect(cmd).toContain('-v /logs:/app/logs');
    });

    test('builds run command with labels', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        labels: {
          'traefik.enable': 'true',
          'com.example.version': '1.0.0',
        },
      });
      expect(cmd).toContain('--label traefik.enable=true');
      expect(cmd).toContain('--label com.example.version=1.0.0');
    });

    test('builds run command with network', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        network: 'mynetwork',
      });
      expect(cmd).toContain('--network mynetwork');
    });

    test('builds run command with restart policy', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        restart: 'unless-stopped',
      });
      expect(cmd).toContain('--restart unless-stopped');
    });

    test('builds run command with health check', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        healthCheck: {
          cmd: 'curl -f http://localhost/ || exit 1',
          interval: '30s',
          timeout: '10s',
          retries: 3,
          startPeriod: '5s',
        },
      });
      expect(cmd).toContain("--health-cmd 'curl -f http://localhost/ || exit 1'");
      expect(cmd).toContain('--health-interval 30s');
      expect(cmd).toContain('--health-timeout 10s');
      expect(cmd).toContain('--health-retries 3');
      expect(cmd).toContain('--health-start-period 5s');
    });

    test('builds run command with --rm flag', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        rm: true,
      });
      expect(cmd).toContain('--rm');
    });

    test('builds run command without detach', () => {
      const cmd = buildRunCommand({
        name: 'myapp',
        image: 'nginx:latest',
        detach: false,
      });
      expect(cmd).not.toContain('-d');
    });
  });

  describe('buildStopCommand', () => {
    test('builds basic stop command', () => {
      expect(buildStopCommand('myapp')).toBe('docker stop myapp');
    });

    test('builds stop command with timeout', () => {
      expect(buildStopCommand('myapp', 30)).toBe('docker stop -t 30 myapp');
    });
  });

  describe('buildRemoveCommand', () => {
    test('builds basic remove command', () => {
      expect(buildRemoveCommand('myapp')).toBe('docker rm myapp');
    });

    test('builds force remove command', () => {
      expect(buildRemoveCommand('myapp', true)).toBe('docker rm -f myapp');
    });
  });

  describe('buildListCommand', () => {
    test('builds basic list command', () => {
      const cmd = buildListCommand();
      expect(cmd).toContain('docker ps');
      expect(cmd).toContain("--format '{{json .}}'");
    });

    test('builds list all command', () => {
      const cmd = buildListCommand({ all: true });
      expect(cmd).toContain('-a');
    });

    test('builds list with filters', () => {
      const cmd = buildListCommand({
        filter: { name: 'myapp', status: 'running' },
      });
      expect(cmd).toContain('--filter name=myapp');
      expect(cmd).toContain('--filter status=running');
    });
  });

  describe('buildLogsCommand', () => {
    test('builds basic logs command', () => {
      expect(buildLogsCommand('myapp')).toBe('docker logs myapp');
    });

    test('builds logs command with tail', () => {
      const cmd = buildLogsCommand('myapp', { tail: 100 });
      expect(cmd).toContain('--tail 100');
    });

    test('builds logs command with timestamps', () => {
      const cmd = buildLogsCommand('myapp', { timestamps: true });
      expect(cmd).toContain('-t');
    });

    test('builds logs command with since', () => {
      const cmd = buildLogsCommand('myapp', { since: '1h' });
      expect(cmd).toContain('--since 1h');
    });
  });

  describe('buildLoginCommand', () => {
    test('builds login command for default registry', () => {
      const cmd = buildLoginCommand({
        username: 'user',
        password: 'pass',
      });
      expect(cmd).toBe('docker login -u user --password-stdin');
    });

    test('builds login command for custom registry', () => {
      const cmd = buildLoginCommand({
        server: 'ghcr.io',
        username: 'user',
        password: 'pass',
      });
      expect(cmd).toBe('docker login -u user --password-stdin ghcr.io');
    });
  });

  describe('buildContainerExistsCommand', () => {
    test('builds container exists check', () => {
      expect(buildContainerExistsCommand('myapp')).toBe(
        'docker container inspect myapp > /dev/null 2>&1'
      );
    });
  });

  describe('buildHealthCheckCommand', () => {
    test('builds health check command', () => {
      expect(buildHealthCheckCommand('myapp')).toBe(
        "docker inspect --format='{{.State.Health.Status}}' myapp"
      );
    });
  });

  describe('buildRenameCommand', () => {
    test('builds rename command', () => {
      expect(buildRenameCommand('old-name', 'new-name')).toBe(
        'docker rename old-name new-name'
      );
    });
  });

  describe('buildNetworkCreateCommand', () => {
    test('builds basic network create', () => {
      expect(buildNetworkCreateCommand('mynetwork')).toBe(
        'docker network create mynetwork'
      );
    });

    test('builds network create with driver', () => {
      expect(buildNetworkCreateCommand('mynetwork', 'bridge')).toBe(
        'docker network create --driver bridge mynetwork'
      );
    });
  });

  describe('buildNetworkExistsCommand', () => {
    test('builds network exists check', () => {
      expect(buildNetworkExistsCommand('mynetwork')).toBe(
        'docker network inspect mynetwork > /dev/null 2>&1'
      );
    });
  });

  describe('buildImagePruneCommand', () => {
    test('builds basic prune command', () => {
      expect(buildImagePruneCommand()).toBe('docker image prune -f');
    });

    test('builds prune all command', () => {
      expect(buildImagePruneCommand({ all: true })).toBe('docker image prune -f -a');
    });

    test('builds prune with filter', () => {
      const cmd = buildImagePruneCommand({ filter: 'until=24h' });
      expect(cmd).toContain('--filter until=24h');
    });
  });

  describe('generateContainerName', () => {
    test('generates container name with timestamp', () => {
      const name = generateContainerName('myservice', '12345');
      expect(name).toBe('myservice_12345');
    });

    test('generates container name with default timestamp', () => {
      const name = generateContainerName('myservice');
      expect(name).toMatch(/^myservice_\d+$/);
    });
  });
});

describe('Shell escaping', () => {
  test('escapes special characters in environment values', () => {
    const cmd = buildRunCommand({
      name: 'myapp',
      image: 'nginx:latest',
      env: {
        MESSAGE: "Hello 'World'",
        PATH: '/usr/bin:/bin',
      },
    });
    expect(cmd).toContain("-e MESSAGE='Hello '\\''World'\\'''");
    expect(cmd).toContain('-e PATH=/usr/bin:/bin');
  });

  test('escapes spaces in volume paths', () => {
    const cmd = buildRunCommand({
      name: 'myapp',
      image: 'nginx:latest',
      volumes: ['/path with spaces:/app'],
    });
    expect(cmd).toContain("-v '/path with spaces:/app'");
  });
});
