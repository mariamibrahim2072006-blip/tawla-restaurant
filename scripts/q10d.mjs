import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log(JSON.stringify(await sql("select id, code, status, subtotal, service, delivery_fee, tax, total from orders where id=109", [])));
