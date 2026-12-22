import cluster from 'node:cluster';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CERT_DIR = path.join(__dirname, 'certs');
const WORKERS = 4;
const PORT = 18443;
const PING_BODY = Buffer.from('{"status":"ok","msg":"pong","session_id":"sess-9981"}');

if (cluster.isPrimary) {
  for (let i = 0; i < WORKERS; i++) cluster.fork();
  console.log(`HTTPS target server listening on https://127.0.0.1:${PORT} (${WORKERS} workers)`);
} else {
  const opts = {
    key: fs.readFileSync(path.join(CERT_DIR, 'server.key')),
    cert: fs.readFileSync(path.join(CERT_DIR, 'server.crt')),
    minVersion: 'TLSv1.3',
  };
  const server = https.createServer(opts, (req, res) => {
    if (req.url && req.url.startsWith('/echo')) {
      const body = Buffer.from(`{"status":"ok","url":"${req.url}","user":"${req.headers['x-user'] || ''}"}`);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Length': body.length,
        'Connection': 'keep-alive',
      });
      res.end(body);
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': PING_BODY.length,
      'Connection': 'keep-alive',
    });
    res.end(PING_BODY);
  });
  server.keepAliveTimeout = 60_000;
  server.maxRequestsPerSocket = 0;
  server.listen(PORT, '127.0.0.1');
}
