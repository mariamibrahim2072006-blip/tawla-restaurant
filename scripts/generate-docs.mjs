#!/usr/bin/env node
// Generates docs/API.md from the route table in the API and docs/DATABASE.md
// from the live schema, so the documentation follows the code.
//   node scripts/generate-docs.mjs
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';

const API = fs.readFileSync('netlify/functions/api.mjs', 'utf8');
const url = process.env.DATABASE_URL || process.env.QA_DATABASE_URL || fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim();
const sql = neon(url);

// --- routes ---------------------------------------------------------------
const routes = new Map();
const add = (path, method) => {
  const key = `${method} ${path}`;
  if (!routes.has(key)) routes.set(key, { method, path, public: /^\/public|^\/auth\/login|^\/health|^\/cron|sitemap|robots/.test(path) });
};

for (const m of API.matchAll(/path === '([^']+)'(?:\s*&&\s*method === '([A-Z]+)')?/g)) add(m[1], m[2] || 'GET');
for (const m of API.matchAll(/method === '([A-Z]+)'\s*&&\s*path === '([^']+)'/g)) add(m[2], m[1]);
for (const line of API.split('\n')) {
  const at = line.indexOf('path.match(');
  if (at < 0) continue;
  const start = line.indexOf('/^', at);
  const end = line.indexOf('$/', start);
  if (start < 0 || end < 0) continue;
  const pattern = line.slice(start + 2, end)
    .replace(/\\\//g, '/')
    .replace(/\([^)]*\)/g, ':id')
    .replace(/(:id\??)+/g, ':id');
  add(pattern, 'GET|POST|PATCH');
}

const rows = [...routes.values()].sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
const api = [
  '# واجهة API — طاولة',
  '',
  '> مولَّد آلياً من `netlify/functions/api.mjs` بالأمر `npm run docs`. لا تعدّله يدوياً.',
  '',
  'كل الطلبات تحت `/api`. المسارات المحمية تحتاج ترويسة `Authorization: Bearer <token>`،',
  'والرمز يُؤخذ من `POST /api/auth/login` بالرمز السري (PIN). الصلاحية تُفحص على الخادم حسب دور الموظف.',
  '',
  `عدد المسارات: ${rows.length}`,
  '',
  '| المسار | الطرق | الوصول |',
  '| --- | --- | --- |',
  ...rows.map((r) => `| \`${r.path}\` | ${r.method.replace(/\|/g, '\\|')} | ${r.public ? 'عام' : 'يحتاج جلسة + صلاحية'} |`),
  '',
  '## رموز الأخطاء',
  '',
  '| الرمز | المعنى |',
  '| --- | --- |',
  '| 400 | بيانات غير صحيحة أو حالة لا تسمح بالعملية |',
  '| 401 | لا جلسة أو رمز غير صالح |',
  '| 403 | الدور لا يملك الصلاحية |',
  '| 404 | السجل غير موجود |',
  '| 429 | محاولات كثيرة (دخول أو طلبات من نفس الجهاز) |',
  '| 503 | الميزة متوقفة بمفتاح تشغيل (مثل استقبال طلبات الموقع) |',
  '',
];
fs.writeFileSync('docs/API.md', api.join('\n'));

// --- schema ---------------------------------------------------------------
const tables = await sql`select table_name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`;
const lines = ['# قاعدة البيانات — طاولة', '', '> مولَّد آلياً من مخطط قاعدة البيانات الحقيقية بالأمر `npm run docs`.', ''];
for (const t of tables) {
  const cols = await sql`select column_name, data_type, is_nullable from information_schema.columns
    where table_name = ${t.table_name} order by ordinal_position`;
  let count = 0;
  try { count = (await sql(`select count(*)::int n from "${t.table_name}"`))[0].n; } catch {}
  lines.push(`## ${t.table_name} (${count} صف)`, '', '| العمود | النوع | إلزامي |', '| --- | --- | --- |');
  for (const c of cols) lines.push(`| ${c.column_name} | ${c.data_type} | ${c.is_nullable === 'NO' ? 'نعم' : ''} |`);
  lines.push('');
}
fs.writeFileSync('docs/DATABASE.md', lines.join('\n'));
console.log(JSON.stringify({ routes: rows.length, tables: tables.length }));
