#!/usr/bin/env node
// Logical backup: every table exported to one JSON file under backups/.
// This is a readable snapshot for recovery and audit; Neon's point-in-time
// restore (Project → Backups) stays the primary recovery path.
//   node scripts/backup.mjs
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const url = process.env.DATABASE_URL || process.env.QA_DATABASE_URL || fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim();
const sql = neon(url);

const tables = (await sql`select table_name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`).map((r) => r.table_name);

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dir = path.join('backups');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `tawla-${stamp}.json.gz`);

const out = { taken_at: new Date().toISOString(), tables: {} };
let rows = 0;
for (const t of tables) {
  const data = await sql(`select * from ${`"${t}"`}`);
  out.tables[t] = data;
  rows += data.length;
}
const gz = zlib.gzipSync(Buffer.from(JSON.stringify(out)));
fs.writeFileSync(file, gz);
const size = (fs.statSync(file).size / 1024).toFixed(1);
console.log(JSON.stringify({ file, tables: tables.length, rows, size_kb: Number(size) }));
