import { readFileSync, readdirSync, statSync } from 'node:fs';

const failures = new Set();

function checkPath(path, read = false) {
  try {
    const stat = statSync(path);
    if (path.endsWith('/') ? !stat.isDirectory() : !stat.isFile()) {
      failures.add(path + ' has the wrong file type');
    } else if (read) {
      const text = readFileSync(path, 'utf8');
      if (!text.trim()) failures.add(path + ' is empty');
      return text;
    }
  } catch (error) {
    failures.add(path + ' is unavailable (' + error.code + ')');
  }
  return '';
}

const contract = checkPath('AGENTS.md', true);
checkPath('ARCHITECTURE.md', true);
checkPath('docs/plans/active/current.md', true);
if (contract.replace(/\r?\n$/, '').split(/\r?\n/).length > 80) {
  failures.add('AGENTS.md exceeds 80 lines');
}

const section = contract.split(/^## Reading order.*$/m)[1]?.split(/^## /m)[0] ?? '';
const paths = new Set(section.match(/(?:[\w.-]+\/)+[\w.-]*|[\w.-]+\.md\b/g) ?? []);
for (const expected of ['ARCHITECTURE.md', 'docs/rules/', 'docs/adr/', 'docs/specs/', 'docs/data-model.md']) {
  if (!paths.has(expected)) failures.add('Reading order missing ' + expected);
}
for (const path of paths) checkPath(path);

const index = checkPath('docs/specs/README.md', true);
const specs = index ? readdirSync('docs/specs', { withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => entry.name) : [];
let rows = 0;
for (const line of index.split(/\r?\n/)) {
  if (!line.includes('|')) continue;
  const [id, title, status] = line.trim().replace(/^\||\|$/g, '').split('|')
    .map(cell => cell.replace(/[*\x60]/g, '').trim());
  if (!/^\d+$/.test(id)) continue;
  rows++;
  if (status === 'DRAFT') continue;
  if (status !== 'APPROVED') {
    failures.add('Invalid status for spec ' + id);
    continue;
  }
  const link = title.match(/\]\(([^)]+)\)/)?.[1].replace(/^\.\//, '');
  const candidates = specs.filter(name => name.startsWith(id + '-') && name.endsWith('.md'));
  if (link ? !candidates.includes(link) : candidates.length !== 1) {
    failures.add('Expected a matching file for APPROVED spec ' + id + ' (' + title + ')');
  } else {
    checkPath('docs/specs/' + (link ?? candidates[0]), true);
  }
}
if (!rows) failures.add('No spec rows found in docs/specs/README.md');

if (failures.size) {
  for (const message of failures) console.error('smoke: ' + message);
  process.exitCode = 1;
} else {
  console.log('smoke: OK');
}
