import { expense } from './tools/expense.mjs';
import { solve } from './tools/solve.mjs';
import { shrink } from './tools/shrink.mjs';
import { readFileSync } from 'node:fs';
import { trim } from './tools/fixture.mjs';
import { check } from './tools/check.mjs';
import { round } from './tools/rounding.mjs';

const commands = new Map(Object.entries({ trim, check, round, solve, shrink, expense }));
const [mode, file, ...extra] = process.argv.slice(2);
try {
  if (!commands.has(mode) || !file || extra.length) throw new RangeError('USAGE node cli.mjs trim|check|round|solve|shrink|expense FILE|-');
  const input = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
  const output = commands.get(mode)(input);
  console.log(JSON.stringify(output, null, 2));
  if (output.matches === false) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof RangeError ? error.message : 'INPUT_ERROR');
  process.exitCode = 2;
}
