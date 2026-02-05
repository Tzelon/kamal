# runon

SSH-based deployment orchestration tool built with Bun + TypeScript.

Inspired by Kamal, built incrementally as a learning experiment.

## Status

🎉 **Phase 2 Complete!** (Refactored to follow Kamal's architecture)

### Phase 1 - Foundation
- [x] Config file parsing (YAML)
- [x] SSH connection + command execution
- [x] Basic `exec` command

### Phase 2 - Docker Integration
- [x] Docker command builders (pull, run, stop, rm, ps, logs)
- [x] Docker executor via SSH
- [x] Registry login support
- [x] `deploy` command with full lifecycle
- [x] `stop` command
- [x] `status` command
- [x] Health check support
- [x] Rollback on deployment failure

### Architecture Refactor (Kamal-style)
- [x] Pure command builders (commands return arrays, don't execute)
- [x] Commander class for multi-host orchestration
- [x] Separate CLI modules per domain
- [x] Base command class with docker() helper

## Quick Start

```bash
# Install dependencies
bun install

# Run in dev mode
bun run dev -- --help

# Build standalone executable
bun run build

# Run tests
bun test
```

## Usage

### Deploy

```bash
# Deploy using config file
runon deploy --config deploy.yml

# Deploy to specific role only
runon deploy --config deploy.yml --role web

# Deploy with custom SSH key
runon deploy --config deploy.yml --key ~/.ssh/deploy_key

# Skip health check
runon deploy --config deploy.yml --skip-health-check

# Custom health check timeout (default: 60s)
runon deploy --config deploy.yml --health-timeout 120
```

### Stop

```bash
# Stop the service on all servers
runon stop --config deploy.yml

# Stop on specific role only
runon stop --config deploy.yml --role web
```

### Status

```bash
# Check container status on all servers
runon status --config deploy.yml

# Check status for specific role
runon status --config deploy.yml --role web
```

### Execute Commands

```bash
# Execute command on a single host
runon exec "ls -la" --host 192.168.1.10 --user deploy --key ~/.ssh/id_rsa

# Execute command using config file
runon exec "docker ps" --config deploy.yml

# Execute on specific role only
runon exec "uptime" --config deploy.yml --role web
```

### Show Configuration

```bash
# Show configuration
runon config --file deploy.yml
```

## Configuration

Example `deploy.yml`:

```yaml
service: myapp
image: ghcr.io/myorg/myapp:latest

servers:
  web:
    hosts:
      - 192.168.1.10
      - 192.168.1.11
  worker:
    hosts:
      - 192.168.1.20

ssh:
  user: deploy
  port: 22

registry:
  server: ghcr.io
  username: myuser
  password: ${GITHUB_TOKEN}

env:
  NODE_ENV: production
  PORT: "3000"
```

## Architecture

Following Kamal's architecture pattern:

```
src/
├── cli/              # CLI command handlers (like Kamal's lib/kamal/cli/)
│   ├── main.ts       # Main entry point with yargs setup
│   ├── base.ts       # Base CLI class
│   └── app.ts        # App commands (deploy, stop, status)
├── commands/         # Pure command builders (like Kamal's lib/kamal/commands/)
│   ├── base.ts       # Base class with docker(), combine(), pipe() helpers
│   ├── app.ts        # Application container commands
│   ├── registry.ts   # Registry commands (login, pull, push)
│   ├── docker.ts     # General Docker commands
│   └── server.ts     # Server-level commands
├── commander/        # Orchestrates execution (like Kamal's lib/kamal/commander.rb)
│   └── index.ts      # Commander class - factory for commands + execution
├── config/           # Configuration parsing and validation
├── ssh/              # SSH client and remote execution
└── index.ts          # Entry point
```

### Key Design Principles (from Kamal)

1. **Commands are pure builders** - They return arrays like `['docker', 'run', '--name', name]` and never execute anything. Execution happens via the Commander/SSH layer.

2. **Commander pattern** - The Commander class is a factory for command objects and orchestrates execution across multiple hosts.

3. **Separation of concerns** - CLI handles user interaction, Commands build shell commands, Commander executes them.

## Tech Stack

- **Runtime**: Bun
- **Language**: TypeScript (strict mode, ESM)
- **CLI**: Yargs
- **SSH**: ssh2
- **Config**: YAML
- **Tests**: Bun test runner

## Deployment Flow

1. **Connect** - Establish SSH connection to each server
2. **Login** - Authenticate with Docker registry (if configured)
3. **Pull** - Pull the latest image
4. **Rename** - Rename existing container to `{service}_old`
5. **Start** - Start new container with the new image
6. **Health Check** - Wait for container to become healthy
7. **Cleanup** - Remove old container

If any step fails, the deployment automatically rolls back by restoring the old container.
