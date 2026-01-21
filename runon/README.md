# runon

SSH-based deployment orchestration tool built with Bun + TypeScript.

Inspired by Kamal, built incrementally as a learning experiment.

## Status

🚧 **Early Development** - Building phase 1:
- [x] Config file parsing (YAML) ✅
- [ ] SSH connection + command execution
- [ ] Basic `exec` command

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

```bash
# Execute command on remote host
runon exec "ls -la" --host 192.168.1.10 --user deploy

# Show configuration
runon config --file deploy.yml
```

## Architecture

```
src/
├── cli/          # Command implementations
├── commands/     # SSH/Docker command builders
├── config/       # Configuration parsing
└── utils/        # Helper functions
```

## Tech Stack

- **Runtime**: Bun
- **Language**: TypeScript (strict mode, ESM)
- **CLI**: Yargs
- **SSH**: ssh2
- **Config**: YAML (Bun native support)
- **Tests**: Bun test runner
