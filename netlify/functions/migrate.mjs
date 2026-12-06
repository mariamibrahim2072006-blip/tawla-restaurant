import { neon } from '@neondatabase/serverless';
import { getConnectionString } from '@netlify/database';
import fs from 'node:fs';
import path from 'node:path';

export const config = { path: '/api/_migrate' };

const DB_URL = (() => {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try { return getConnectionString(); } catch (e) { return null; }
})();

export default async function handler(req) {
  const secret = req.headers.get('x-migrate-secret');
  if (!process.env.MIGRATE_SECRET || secret !== process.env.MIGRATE_SECRET) {
    return new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 });
  }
  if (!DB_URL) return new Response(JSON.stringify({ error: 'no database url in env', env: Object.keys(process.env).filter(k => /DATA|POSTGRES|NEON/i.test(k)) }), { status: 500 });
  const sql = neon(DB_URL);
  const out = [];
  try {
    const schemaPath = path.join(process.cwd(), 'db', 'schema.sql');
    const text = fs.readFileSync(schemaPath, 'utf8');
    const statements = text.split(/;\s*\n/).map(s => s.trim()).filter(s => s && !s.startsWith('--'));
    for (const st of statements) await sql.query(st);
    out.push(`schema: ${statements.length} statements`);
    const [{ n }] = await sql`select count(*)::int as n from menu_items`;
    if (n === 0) {
      out.push('seed: pending (run seed function)');
    } else {
      out.push(`menu_items: ${n}`);
    }
    return new Response(JSON.stringify({ ok: true, out }), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e.message || e), out }), { status: 500, headers: { 'content-type': 'application/json' } });
  }
}
