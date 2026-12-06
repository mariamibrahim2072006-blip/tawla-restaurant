// Applies one SQL file to the TAWLA database. Idempotent files only.
// Usage: DATABASE_URL=postgres://... node scripts/db-migrate.mjs db/schema-v2.sql
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';

const url = process.env.DATABASE_URL;
const file = process.argv[2];
if (!url || !file) {
  console.error('usage: DATABASE_URL=... node scripts/db-migrate.mjs <file.sql>');
  process.exit(1);
}
const sql = neon(url);

/** Split SQL on top-level semicolons, keeping $$ blocks and quoted strings whole. */
function splitStatements(text) {
  const out = [];
  let cur = '';
  let i = 0;
  let dollar = null; // active dollar-quote tag, e.g. '$$'
  let quote = null; // active single/double quote
  while (i < text.length) {
    const ch = text[i];
    const rest = text.slice(i);
    if (!dollar && !quote && ch === '-' && text[i + 1] === '-') {
      const nl = text.indexOf('\n', i);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (!dollar && !quote && ch === '$') {
      const m = rest.match(/^\$[A-Za-z_]*\$/);
      if (m) {
        dollar = m[0];
        cur += m[0];
        i += m[0].length;
        continue;
      }
    } else if (dollar && rest.startsWith(dollar)) {
      cur += dollar;
      i += dollar.length;
      dollar = null;
      continue;
    }
    if (!dollar) {
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (ch === ';') {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
        i += 1;
        continue;
      }
    }
    cur += ch;
    i += 1;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const statements = splitStatements(fs.readFileSync(file, 'utf8'));
console.log('statements:', statements.length);
let ok = 0;
for (const st of statements) {
  try {
    await sql([st]);
    ok += 1;
  } catch (e) {
    console.error('FAILED:', st.slice(0, 120).replace(/\s+/g, ' '));
    console.error('  ', e.message);
    process.exit(1);
  }
}
console.log('applied:', ok, 'of', statements.length);
