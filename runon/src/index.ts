#!/usr/bin/env bun

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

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
      console.log('Loading config from:', argv.file);
      // TODO: Implement config parsing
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
