import cluster from 'node:cluster';
import http from 'node:http';

const WORKERS = 4;
const PORT = 18080;
const BODY = Buffer.from('{"status":"ok","msg":"pong"}');

if (cluster.isPrimary) {
  for (let i = 0; i < WORKERS; i++) cluster.fork();
  console.log(`target server listening on 127.0.0.1:${PORT} (${WORKERS} workers)`);
} else {
  const server = http.createServer((req, res) => {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': BODY.length,
      'Connection': 'keep-alive',
    });
    res.end(BODY);
  });
  server.keepAliveTimeout = 60_000;
  server.maxRequestsPerSocket = 0;
  server.listen(PORT, '127.0.0.1');
}
