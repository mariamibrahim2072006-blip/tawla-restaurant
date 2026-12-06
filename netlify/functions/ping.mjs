export const config = { path: '/api/ping' };
export default async function handler() {
  return new Response(JSON.stringify({ ok: true, env: Object.keys(process.env).filter(k => /DATA|NEON|POSTGRES|MIGRATE/i.test(k)) }), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}
