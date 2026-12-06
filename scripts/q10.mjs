import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['deliveries','delivery_zones','drivers','addresses','customers']) {
  const r = await sql("select column_name, data_type, is_nullable from information_schema.columns where table_name=$1 order by ordinal_position", [t]);
  console.log(t, '::', r.map(x=>`${x.column_name}:${x.data_type}${x.is_nullable==='NO'?'!':''}`).join(', '));
}
const cons = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='deliveries'::regclass and contype='c'", []);
console.log('deliveries checks', JSON.stringify(cons));
const cons2 = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='drivers'::regclass and contype='c'", []);
console.log('drivers checks', JSON.stringify(cons2));
const cons3 = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='delivery_zones'::regclass and contype='c'", []);
console.log('zones checks', JSON.stringify(cons3));
