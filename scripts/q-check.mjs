import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const [tb] = await sql`select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines`;
const [c] = await sql`select (select count(*)::int from orders) o,(select count(*)::int from orders where status='paid') p,(select count(*)::int from refunds) r,(select count(*)::int from staff) s,(select count(*)::int from drivers) dr,(select count(*)::int from deliveries) dl`;
const [drift] = await sql`select count(*)::int n from ingredients i where round(i.qty,3) <> round((select coalesce(sum(bs.qty),0) from branch_stock bs where bs.ingredient_id=i.id),3)`;
const [neg] = await sql`select count(*)::int n from branch_stock where qty<0`;
console.log(JSON.stringify({trial:tb, counts:c, drift:drift.n, negative:neg.n}));
