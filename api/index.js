import handler from '../netlify/functions/api.mjs';

export default async function (req, res) {
  try {
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const url = new URL(req.url, `${proto}://${req.headers.host || 'localhost'}`);
    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) body = JSON.stringify(req.body);
      else if (typeof req.body === 'string') body = req.body;
    }
    const request = new Request(url.toString(), {
      method: req.method,
      headers: Object.fromEntries(Object.entries(req.headers).filter(([, v]) => typeof v === 'string')),
      body,
    });
    const response = await handler(request);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => res.setHeader(key, value));
    const text = await response.text();
    res.end(text);
  } catch (err) {
    // The message goes to the logs, never to the caller: an internal error must not
    // hand a client a stack trace or a database error string.
    console.error('unhandled api error', err);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'حدث خطأ غير متوقع، حاول مرة أخرى' }));
  }
}
