#!/usr/bin/env bun

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { loadAndResolveConfig } from './config/index.ts';
import { createSSHClient, execWithConfig } from './ssh/index.ts';
import { deploy, stop, status } from './deploy/index.ts';

async function main() {
  await yargs(hideBin(process.argv))
    .scriptName('runon')
    .usage('$0 <command> [options]')
    .command('exec <command>', 'Execute a command on remote host', (yargs) => {
      return yargs
        .positional('command', {
          describe: 'Command to execute',
          type: 'string',
        })
        .option('config', {
          alias: 'c',
          describe: 'Config file path (use config-based execution)',
          type: 'string',
        })
        .option('host', {
          alias: 'h',
          describe: 'Remote host (for standalone execution)',
          type: 'string',
        })
        .option('user', {
          alias: 'u',
          describe: 'SSH user',
          type: 'string',
          default: 'root',
        })
        .option('port', {
          alias: 'p',
          describe: 'SSH port',
          type: 'number',
          default: 22,
        })
        .option('key', {
          alias: 'i',
          describe: 'SSH private key path',
          type: 'string',
        })
        .option('password', {
          describe: 'SSH password (not recommended, use keys)',
          type: 'string',
        })
        .option('role', {
          describe: 'Only execute on servers with this role (config mode only)',
          type: 'string',
        })
        .check((argv) => {
          if (!argv.config && !argv.host) {
            throw new Error('Either --config or --host must be specified');
          }
          return true;
        });
    }, async (argv) => {
      try {
        const command = argv.command as string;

        // Config-based execution
        if (argv.config) {
          console.log(`\n🚀 Executing on servers from config: ${argv.config}\n`);

          const config = await loadAndResolveConfig(argv.config);
          const results = await execWithConfig(config, command, {
            role: argv.role,
            privateKeyPath: argv.key,
          });

          for (const { server, result, error } of results) {
            const serverLabel = server.role
              ? `${server.host} (${server.role})`
              : server.host;

            if (error) {
              console.log(`\n❌ ${serverLabel}: ${error.message}`);
              continue;
            }

            console.log(`\n✅ ${serverLabel}:`);

            if (result.stdout) {
              console.log('Output:');
              console.log(result.stdout.trim());
            }

            if (result.stderr) {
              console.log('Errors:');
              console.log(result.stderr.trim());
            }

            console.log(`Exit code: ${result.exitCode}`);
          }

          const failedCount = results.filter(r => r.error || r.result.exitCode !== 0).length;
          if (failedCount > 0) {
            console.log(`\n⚠️  ${failedCount} of ${results.length} executions failed`);
            process.exit(1);
          } else {
            console.log(`\n✨ All ${results.length} executions successful`);
          }
        }
        // Standalone execution
        else if (argv.host) {
          console.log(`\n🚀 Executing on ${argv.host}\n`);

          // Load private key if specified
          let privateKey: Buffer | undefined;
          if (argv.key) {
            const file = Bun.file(argv.key);
            const exists = await file.exists();
            if (!exists) {
              throw new Error(`SSH key file not found: ${argv.key}`);
            }
            privateKey = Buffer.from(await file.text());
          }

          const client = createSSHClient({
            host: argv.host,
            port: argv.port,
            username: argv.user,
            password: argv.password,
            privateKey,
          });

          await client.connect();
          console.log('✅ Connected');

          const result = await client.exec(command);
          client.disconnect();

          if (result.stdout) {
            console.log('\nOutput:');
            console.log(result.stdout.trim());
          }

          if (result.stderr) {
            console.log('\nErrors:');
            console.log(result.stderr.trim());
          }

          console.log(`\nExit code: ${result.exitCode}`);

          if (result.exitCode !== 0) {
            process.exit(result.exitCode);
          }
        }
      } catch (error) {
        if (error instanceof Error) {
          console.error('\n❌ Error:', error.message);
          process.exit(1);
        }
        throw error;
      }
    })
    .command('config', 'Show configuration', (yargs) => {
      return yargs
        .option('file', {
          alias: 'f',
          describe: 'Config file path',
          type: 'string',
          default: 'deploy.yml',
        });
    }, async (argv) => {
      try {
        const config = await loadAndResolveConfig(argv.file);

        console.log('\n📋 Configuration loaded successfully!\n');
        console.log('Service:', config.service);
        console.log('Image:', config.image);
        console.log('\nServers:');
        for (const server of config.normalizedServers) {
          if (server.role) {
            console.log(`  - ${server.host} (${server.role})`);
          } else {
            console.log(`  - ${server.host}`);
          }
        }

        console.log('\nSSH Config:');
        console.log(`  User: ${config.ssh.user}`);
        console.log(`  Port: ${config.ssh.port}`);

        if (config.env) {
          console.log('\nEnvironment Variables:');
          for (const [key, value] of Object.entries(config.env)) {
            console.log(`  ${key}: ${value}`);
          }
        }

        if (config.registry) {
          console.log('\nRegistry:');
          if (config.registry.server) console.log(`  Server: ${config.registry.server}`);
          if (config.registry.username) console.log(`  Username: ${config.registry.username}`);
        }

        if (config.builder) {
          console.log('\nBuilder:');
          if (config.builder.arch) console.log(`  Architecture: ${config.builder.arch}`);
        }

        if (config.deploy_timeout) {
          console.log(`\nDeploy Timeout: ${config.deploy_timeout} minutes`);
        }

        console.log('');
      } catch (error) {
        if (error instanceof Error) {
          console.error('❌ Error loading config:', error.message);
          process.exit(1);
        }
        throw error;
      }
    })
    .command('deploy', 'Deploy the service to remote servers', (yargs) => {
      return yargs
        .option('config', {
          alias: 'c',
          describe: 'Config file path',
          type: 'string',
          default: 'deploy.yml',
        })
        .option('key', {
          alias: 'i',
          describe: 'SSH private key path',
          type: 'string',
        })
        .option('role', {
          describe: 'Only deploy to servers with this role',
          type: 'string',
        })
        .option('skip-health-check', {
          describe: 'Skip health check after deployment',
          type: 'boolean',
          default: false,
        })
        .option('health-timeout', {
          describe: 'Health check timeout in seconds',
          type: 'number',
          default: 60,
        });
    }, async (argv) => {
      try {
        console.log(`\n🚀 Deploying from config: ${argv.config}\n`);

        const config = await loadAndResolveConfig(argv.config);

        console.log(`Service: ${config.service}`);
        console.log(`Image: ${config.image}`);
        console.log(`Servers: ${config.normalizedServers.length}`);
        console.log('');

        const result = await deploy(config, {
          role: argv.role,
          privateKeyPath: argv.key,
          skipHealthCheck: argv.skipHealthCheck,
          healthCheckTimeout: (argv.healthTimeout as number) * 1000,
        });

        for (const serverResult of result.results) {
          const serverLabel = serverResult.server.role
            ? `${serverResult.server.host} (${serverResult.server.role})`
            : serverResult.server.host;

          if (serverResult.success) {
            console.log(`✅ ${serverLabel}: Deployed successfully`);
            for (const step of serverResult.steps) {
              console.log(`   - ${step.name}: ${step.success ? '✓' : '✗'}`);
            }
          } else {
            console.log(`❌ ${serverLabel}: ${serverResult.error?.message}`);
            for (const step of serverResult.steps) {
              const mark = step.success ? '✓' : '✗';
              console.log(`   - ${step.name}: ${mark}${step.error ? ` (${step.error})` : ''}`);
            }
          }
        }

        console.log(`\n⏱️  Total time: ${(result.totalDuration / 1000).toFixed(1)}s`);

        if (!result.success) {
          const failedCount = result.results.filter(r => !r.success).length;
          console.log(`\n⚠️  ${failedCount} of ${result.results.length} deployments failed`);
          process.exit(1);
        } else {
          console.log(`\n✨ All ${result.results.length} deployments successful`);
        }
      } catch (error) {
        if (error instanceof Error) {
          console.error('\n❌ Error:', error.message);
          process.exit(1);
        }
        throw error;
      }
    })
    .command('stop', 'Stop the service on remote servers', (yargs) => {
      return yargs
        .option('config', {
          alias: 'c',
          describe: 'Config file path',
          type: 'string',
          default: 'deploy.yml',
        })
        .option('key', {
          alias: 'i',
          describe: 'SSH private key path',
          type: 'string',
        })
        .option('role', {
          describe: 'Only stop on servers with this role',
          type: 'string',
        });
    }, async (argv) => {
      try {
        console.log(`\n🛑 Stopping service from config: ${argv.config}\n`);

        const config = await loadAndResolveConfig(argv.config);

        const results = await stop(config, {
          role: argv.role,
          privateKeyPath: argv.key,
        });

        for (const result of results) {
          const serverLabel = result.server.role
            ? `${result.server.host} (${result.server.role})`
            : result.server.host;

          if (result.success) {
            console.log(`✅ ${serverLabel}: Stopped`);
          } else {
            console.log(`❌ ${serverLabel}: ${result.error?.message || 'Failed to stop'}`);
          }
        }

        const failedCount = results.filter(r => !r.success).length;
        if (failedCount > 0) {
          console.log(`\n⚠️  ${failedCount} of ${results.length} stops failed`);
          process.exit(1);
        } else {
          console.log(`\n✨ Service stopped on all ${results.length} servers`);
        }
      } catch (error) {
        if (error instanceof Error) {
          console.error('\n❌ Error:', error.message);
          process.exit(1);
        }
        throw error;
      }
    })
    .command('status', 'Show status of containers on remote servers', (yargs) => {
      return yargs
        .option('config', {
          alias: 'c',
          describe: 'Config file path',
          type: 'string',
          default: 'deploy.yml',
        })
        .option('key', {
          alias: 'i',
          describe: 'SSH private key path',
          type: 'string',
        })
        .option('role', {
          describe: 'Only check servers with this role',
          type: 'string',
        });
    }, async (argv) => {
      try {
        console.log(`\n📊 Checking status from config: ${argv.config}\n`);

        const config = await loadAndResolveConfig(argv.config);

        const results = await status(config, {
          role: argv.role,
          privateKeyPath: argv.key,
        });

        for (const result of results) {
          const serverLabel = result.server.role
            ? `${result.server.host} (${result.server.role})`
            : result.server.host;

          if (result.error) {
            console.log(`❌ ${serverLabel}: ${result.error.message}`);
            continue;
          }

          console.log(`📦 ${serverLabel}:`);
          if (result.containers.length === 0) {
            console.log('   No containers found');
          } else {
            for (const container of result.containers) {
              console.log(`   - ${container.name}: ${container.status}`);
              console.log(`     Image: ${container.image}`);
            }
          }
        }

        console.log('');
      } catch (error) {
        if (error instanceof Error) {
          console.error('\n❌ Error:', error.message);
          process.exit(1);
        }
        throw error;
      }
    })
    .demandCommand(1, 'You need to specify a command')
    .help()
    .alias('help', 'h')
    .strict()
    .parse();
}

main().catch((error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
