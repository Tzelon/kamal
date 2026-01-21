import { describe, test, expect } from 'bun:test';
import { App, Registry, Docker, Server, Base } from '../src/commands/index.ts';
import type { ResolvedConfig } from '../src/config/types.ts';

// Mock config for testing
const mockConfig: ResolvedConfig = {
  service: 'myapp',
  image: 'ghcr.io/myorg/myapp:latest',
  servers: ['192.168.1.10'],
  ssh: {
    user: 'deploy',
    port: 22,
    keys: [],
  },
  normalizedServers: [{ host: '192.168.1.10' }],
  env: {
    NODE_ENV: 'production',
    PORT: '3000',
  },
  registry: {
    server: 'ghcr.io',
    username: 'myuser',
    password: 'secret',
  },
};

describe('Commands - Pure Builders', () => {
  describe('App commands', () => {
    test('run() builds docker run command', () => {
      const app = new App(mockConfig);
      const cmd = app.run();
      const cmdStr = Base.toString(cmd);

      expect(cmdStr).toContain('docker run');
      expect(cmdStr).toContain('--detach');
      expect(cmdStr).toContain('--restart unless-stopped');
      expect(cmdStr).toContain('--name myapp');
      expect(cmdStr).toContain('--env NODE_ENV=production');
      expect(cmdStr).toContain('--env PORT=3000');
      expect(cmdStr).toContain('--label service=myapp');
      expect(cmdStr).toContain('ghcr.io/myorg/myapp:latest');
    });

    test('run() with role adds role label', () => {
      const app = new App(mockConfig, { role: 'web' });
      const cmd = app.run();
      const cmdStr = Base.toString(cmd);

      expect(cmdStr).toContain('--name myapp-web');
      expect(cmdStr).toContain('--label role=web');
    });

    test('start() builds docker start command', () => {
      const app = new App(mockConfig);
      const cmd = app.start();
      expect(Base.toString(cmd)).toBe('docker start myapp');
    });

    test('stop() builds docker stop command', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.stop())).toBe('docker stop myapp');
    });

    test('stop() with timeout', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.stop(30))).toBe('docker stop -t 30 myapp');
    });

    test('remove() builds docker rm command', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.remove())).toBe('docker rm myapp');
    });

    test('remove() with force', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.remove(true))).toBe('docker rm -f myapp');
    });

    test('logs() builds docker logs command', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.logs())).toBe('docker logs myapp');
    });

    test('logs() with options', () => {
      const app = new App(mockConfig);
      const cmd = app.logs({ lines: 100, timestamps: true });
      const cmdStr = Base.toString(cmd);
      expect(cmdStr).toContain('--tail 100');
      expect(cmdStr).toContain('-t');
    });

    test('status() builds health check command', () => {
      const app = new App(mockConfig);
      const cmdStr = Base.toString(app.status());
      expect(cmdStr).toContain('docker inspect');
      expect(cmdStr).toContain('--format');
      expect(cmdStr).toContain('Health');
    });

    test('rename() builds docker rename command', () => {
      const app = new App(mockConfig);
      expect(Base.toString(app.rename('myapp_old'))).toBe('docker rename myapp myapp_old');
    });

    test('containerName with role', () => {
      const app = new App(mockConfig, { role: 'worker' });
      expect(app.containerName).toBe('myapp-worker');
    });
  });

  describe('Registry commands', () => {
    test('login() builds docker login command', () => {
      const registry = new Registry(mockConfig);
      const cmd = registry.login();
      const cmdStr = Base.toString(cmd);

      expect(cmdStr).toBe('docker login -u myuser --password-stdin ghcr.io');
    });

    test('login() without server', () => {
      const configNoServer = {
        ...mockConfig,
        registry: { username: 'user', password: 'pass' },
      };
      const registry = new Registry(configNoServer);
      const cmd = registry.login();
      expect(Base.toString(cmd)).toBe('docker login -u user --password-stdin');
    });

    test('logout() builds docker logout command', () => {
      const registry = new Registry(mockConfig);
      expect(Base.toString(registry.logout())).toBe('docker logout ghcr.io');
    });

    test('pull() builds docker pull command', () => {
      const registry = new Registry(mockConfig);
      expect(Base.toString(registry.pull())).toBe('docker pull ghcr.io/myorg/myapp:latest');
    });

    test('pull() with custom image', () => {
      const registry = new Registry(mockConfig);
      expect(Base.toString(registry.pull('nginx:latest'))).toBe('docker pull nginx:latest');
    });

    test('push() builds docker push command', () => {
      const registry = new Registry(mockConfig);
      expect(Base.toString(registry.push())).toBe('docker push ghcr.io/myorg/myapp:latest');
    });

    test('tag() builds docker tag command', () => {
      const registry = new Registry(mockConfig);
      expect(Base.toString(registry.tag('img:v1', 'img:v2'))).toBe('docker tag img:v1 img:v2');
    });
  });

  describe('Docker commands', () => {
    test('installed() checks docker version', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.installed())).toBe('docker --version');
    });

    test('createNetwork() builds network create command', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.createNetwork('mynet'))).toBe('docker network create mynet');
    });

    test('createNetwork() with driver', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.createNetwork('mynet', 'bridge'))).toBe(
        'docker network create --driver bridge mynet'
      );
    });

    test('listContainers() builds docker ps command', () => {
      const docker = new Docker(mockConfig);
      const cmd = docker.listContainers({ all: true });
      const cmdStr = Base.toString(cmd);
      expect(cmdStr).toContain('docker ps');
      expect(cmdStr).toContain('-a');
      expect(cmdStr).toContain('--format');
    });

    test('listContainers() with filters', () => {
      const docker = new Docker(mockConfig);
      const cmd = docker.listContainers({ filter: { name: 'myapp', status: 'running' } });
      const cmdStr = Base.toString(cmd);
      expect(cmdStr).toContain('--filter name=myapp');
      expect(cmdStr).toContain('--filter status=running');
    });

    test('pruneImages() builds prune command', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.pruneImages())).toBe('docker image prune -f');
    });

    test('pruneImages() with all', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.pruneImages({ all: true }))).toBe('docker image prune -f -a');
    });

    test('pruneContainers() builds prune command', () => {
      const docker = new Docker(mockConfig);
      expect(Base.toString(docker.pruneContainers())).toBe('docker container prune -f');
    });
  });

  describe('Server commands', () => {
    test('makeDirectory() builds mkdir command', () => {
      const server = new Server(mockConfig);
      expect(Base.toString(server.makeDirectory('/app/data'))).toBe('mkdir -p /app/data');
    });

    test('removeDirectory() builds rm command', () => {
      const server = new Server(mockConfig);
      expect(Base.toString(server.removeDirectory('/app/data'))).toBe('rm -rf /app/data');
    });

    test('fileExists() builds test command', () => {
      const server = new Server(mockConfig);
      expect(Base.toString(server.fileExists('/app/config.yml'))).toBe('test -f /app/config.yml');
    });

    test('uptime() builds uptime command', () => {
      const server = new Server(mockConfig);
      expect(Base.toString(server.uptime())).toBe('uptime');
    });
  });

  describe('Base class utilities', () => {
    test('toString() converts command array to string', () => {
      const cmd = ['docker', 'run', '--name', 'test', 'nginx'];
      expect(Base.toString(cmd)).toBe('docker run --name test nginx');
    });

    test('toString() filters null and undefined', () => {
      const cmd = ['docker', null, 'run', undefined, 'nginx'];
      expect(Base.toString(cmd)).toBe('docker run nginx');
    });
  });
});
