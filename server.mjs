// Self-hosted server for Docker and local runs. Vercel uses api/index.js instead;
// both hand the same request to netlify/functions/api.mjs, so there is one API.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import handler from './netlify/functions/api.mjs';

const PORT = Number(process.env.PORT || 8080);
const DIST = path.join(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendFile(res, file, status = 200) {
  try {
    const body = fs.readFileSync(file);
    res.writeHead(status, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const apiPath = url.pathname === '/sitemap.xml' || url.pathname === '/robots.txt' || url.pathname.startsWith('/api/');
  if (apiPath) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
    const request = new Request(url.toString(), {
      method: req.method,
      headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === 'string')),
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    });
    try {
      const response = await handler(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } catch (err) {
      console.error('unhandled api error', err);
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'حدث خطأ غير متوقع، حاول مرة أخرى' }));
    }
    return;
  }
  // The storefront lives at /site and everything else is the single-page app.
  if (url.pathname === '/site' || url.pathname.startsWith('/site/')) {
    return sendFile(res, path.join(DIST, 'site.html'));
  }
  const candidate = path.join(DIST, path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
  if (url.pathname !== '/' && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return sendFile(res, candidate);
  }
  return sendFile(res, path.join(DIST, 'index.html'));
});

server.listen(PORT, () => {
  console.log(`TAWLA listening on http://localhost:${PORT}`);
});
