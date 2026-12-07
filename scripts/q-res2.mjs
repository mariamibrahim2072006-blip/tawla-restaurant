import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const ins = (code, t, s) => sql`insert into reservations (branch_id,name,phone,party_size,reserved_at,ends_at,duration_min,table_id,status,source,code) values (1,'QA c','01000000001',2,${t}::timestamptz,${s}::timestamptz,90,1,'pending','web',${code}) returning id`;
try {
  await ins('QA1','2026-12-10T19:00:00+02:00','2026-12-10T20:30:00+02:00');
  try { await ins('QA2','2026-12-10T19:30:00+02:00','2026-12-10T21:00:00+02:00'); console.log('SECOND SUCCEEDED - bad'); }
  catch (e) { console.log('overlap refused:', e.code); }
  await ins('QA3','2026-12-10T20:30:00+02:00','2026-12-10T22:00:00+02:00');
  console.log('back-to-back accepted');
} catch (e) { console.log('failed', e.code, String(e.message).slice(0,90)); }
await sql`delete from reservations where code like 'QA%'`;
console.log('left', (await sql`select count(*)::int n from reservations`)[0].n);
