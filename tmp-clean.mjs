import { neon } from '@neondatabase/serverless';
const sql = neon(process.env.DATABASE_URL);
for (const o of await sql`select id from orders where code='ORD-1197'`) {
  await sql`delete from order_items where order_id = ${o.id}`;
  try { await sql`delete from order_events where order_id = ${o.id}`; } catch (e) {}
  try { await sql`delete from order_status_history where order_id = ${o.id}`; } catch (e) {}
  await sql`delete from orders where id = ${o.id}`;
}
await sql`delete from service_requests`;
await sql`update dining_tables set status='free', waiter_id=null, status_changed_at=null where status <> 'free' or waiter_id is not null`;
console.log('orders left', JSON.stringify(await sql`select count(*)::int as n from orders where code='ORD-1197'`));
console.log('requests left', JSON.stringify(await sql`select count(*)::int as n from service_requests`));
console.log('tables', JSON.stringify(await sql`select status, count(*)::int as n from dining_tables group by status`));
