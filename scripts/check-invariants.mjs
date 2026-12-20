import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const skip = new Set(['node_modules', '.next', '.git', 'dist', 'coverage', 'build']);
const source = /\.(?:[cm]?[jt]sx?|css|scss|less|vue|svelte|html|mdx|sql|prisma|jsonc?|ya?ml|sh|py|toml|graphql|sass|astro|env(?:\..*)?)$/i;

function snapshot(root) {
  const files = new Map();
  let count = 0;
  function visit(dir) {
    for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
      const path = dir + entry.name;
      if (entry.isDirectory()) {
        // Intentional violations are checked separately with each case as root.
        if (!skip.has(entry.name) && path !== 'scripts/fixtures/invariants') visit(path + '/');
      } else if (entry.isFile()) {
        count++;
        if (source.test(path) || path === 'docs/tech-debt.md' || entry.name === 'Makefile') {
          files.set(path, readFileSync(resolve(root, path), 'utf8'));
        }
      }
    }
  }
  visit('');
  return { files, count };
}

function rule(id, description, inspect) {
  return {
    id, description,
    check(root) {
      const { files } = typeof root === 'string' ? snapshot(root) : root;
      const violations = [];
      for (const [path, text] of files) {
        if (path === 'docs/tech-debt.md') continue;
        function report(index, message = description) {
          const line = text.slice(0, index).split('\n').length;
          violations.push(path + ':' + line + ' ' + message);
        }
        inspect({ path, text, files, report });
      }
      return violations;
    },
  };
}

function flag(text, pattern, report) {
  for (const match of text.matchAll(pattern)) report(match.index);
}

export const RULES = [
  rule('R-CONSOLE-LOG', 'Remove console.log and console.debug calls', ({ path, text, report }) => {
    if (/^apps\/web\/src\/(?:features|components)\/.*\.[cm]?[jt]sx?$/.test(path)) {
      flag(text, /\bconsole\s*\??\.\s*(?:log|debug)\s*(?:\?\.\s*)?\(/g, report);
    }
  }),
  rule('R-SQL-RAW', 'Move raw SQL to src/server/repositories', ({ path, text, report }) => {
    if (!/(^|\/)src\/server\/repositories\//.test(path)) {
      flag(text, /\$(?:query|execute)Raw(?:Unsafe|Typed)?\b/g, report);
    }
  }),
  rule('R-DOMAIN-HARDCODE', 'Use ALLOWED_EMAIL_DOMAIN', ({ path, text, report }) => {
    if (/(^|\/)(?:tests?|__tests__|fixtures|docs)\//.test(path) || /(^|\/)\.env\.example$/.test(path)) return;
    // Mask only recognized native annotations on matching Prisma fields, preserving offsets.
    const input = path.endsWith('.prisma')
      ? text
          .replace(/^([ \t]*\w+[ \t]+String\??[ \t]+)@db\.VarChar(?=\(\d+\))/gm, '$1 db.VarChar')
          .replace(/^([ \t]*\w+[ \t]+Decimal[ \t]+)@db\.Decimal(?=\((?:4,\s*2|10,\s*4)\)[ \t]*\r?$)/gm, '$1 db.Decimal')
          .replace(/^([ \t]*\w+[ \t]+DateTime[ \t]+)@db\.Date(?=[ \t]*\r?$)/gm, '$1 db.Date')
      : text;
    flag(input, /@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}(?![\w/-])/gi, report);
  }),
  rule('R-THEME-HEX', 'Use a theme token', ({ path, text, report }) => {
    if (/(^|\/)src\/(?:features|components)\//.test(path)) {
      flag(text, /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})(?![\w-])|\b(?:rgb|hsl)a?\s*\(/gi, report);
    }
  }),
  rule('R-ANON-LEAK', 'Check isAnonymous before exposing authorId', ({ text, report }) => {
    const definition = /\b(?:function\s+|(?:const|let|var)\s+)(?:toPublicPost|toPublicComment)\b|(?:^|[,{;])\s*(?:async\s+)?(?:toPublicPost|toPublicComment)\s*\([^)]*\)\s*\{/m;
    const index = text.search(/\bauthorId\b/);
    if (index >= 0 && definition.test(text) && !/\bisAnonymous\b/.test(text)) report(index);
  }),
  rule('R-TODO-DEBT', 'Register TODO in docs/tech-debt.md', ({ text, files, report }) => {
    const ledger = files.get('docs/tech-debt.md') ?? '';
    const ids = new Set(Array.from(ledger.matchAll(/^[ \t]*\|?[ \t]*([^\s|]+)[ \t]*\|/gm), m => m[1]));
    for (const m of text.matchAll(/\bTODO\(([^)\r\n]*)\)?/g)) {
      if (!m[0].endsWith(')') || !ids.has(m[1].trim())) report(m.index, 'Missing debt row for ' + m[0]);
    }
  }),
];

export function scan(root) {
  const tree = snapshot(root);
  const errors = RULES.flatMap(rule => rule.check(tree).map(message =>
    rule.id + '  ' + message.replace(/:(\d+|null) /, ':$1  ')));
  return { errors, count: tree.count };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, count } = scan(process.argv[2] ?? process.cwd());
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('check-invariants: OK (' + count + ' files scanned)');
  }
}
