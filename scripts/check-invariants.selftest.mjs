import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { RULES, scan } from './check-invariants.mjs';

const base = fileURLToPath(new URL('./fixtures/invariants/', import.meta.url));
const counts = { pass: 0, fail: 0 };
const problems = [];

for (const { id } of RULES) {
  for (const kind of Object.keys(counts)) {
    const dir = join(base, kind, id);
    const cases = existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter(f => f.isDirectory()) : [];
    if (!cases.length) problems.push('missing fixtures for ' + id + ' (' + kind + ')');
    for (const fixture of cases) {
      counts[kind]++;
      const { errors, count } = scan(join(dir, fixture.name));
      const valid = kind === 'pass' ? !errors.length :
        errors.length > 0 && errors.every(line => line.startsWith(id + '  '));
      if (!count || !valid) {
        problems.push(kind + '/' + id + '/' + fixture.name +
          '\n  expected ' + (kind === 'pass' ? 'clean' : id) +
          '\n  received ' + (count ? errors.join('\n  ') || 'clean' : 'empty directory'));
      }
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('selftest: ' + RULES.length + ' rules covered, ' +
    counts.pass + ' pass + ' + counts.fail + ' fail fixtures, all green');
}
