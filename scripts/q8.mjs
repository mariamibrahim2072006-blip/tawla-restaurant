import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim());
await sql("update attendance set minutes_late = greatest(0, minutes_late - 10) where work_date = '2026-12-06'::date", []);
await sql("update attendance set day_status = 'present' where work_date = '2026-12-06'::date and minutes_late = 0 and day_status = 'late'", []);
console.log(JSON.stringify(await sql('select employee_id, minutes_late, day_status, break_minutes, overtime_minutes from attendance order by employee_id', [])));
