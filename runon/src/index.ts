#!/usr/bin/env bun

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { loadAndResolveConfig } from './config/index.ts';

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
        .option('host', {
          alias: 'h',
          describe: 'Remote host',
          type: 'string',
          demandOption: true,
        })
        .option('user', {
          alias: 'u',
          describe: 'SSH user',
          type: 'string',
          default: 'root',
        });
    }, async (argv) => {
      console.log('Executing command:', argv.command);
      console.log('On host:', argv.host);
      console.log('As user:', argv.user);
      // TODO: Implement SSH execution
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
