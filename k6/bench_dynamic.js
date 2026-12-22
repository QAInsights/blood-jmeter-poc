import http from 'k6/http';
import { check } from 'k6';

const csvLines = open('../users.csv').trim().split('\n').slice(1);
const users = csvLines.map((line) => {
  const [user, token] = line.split(',');
  return { user, token };
});

const MSG_RE = /"msg":"([^"]+)"/;

export const options = {
  scenarios: {
    dynamic: {
      executor: 'per-vu-iterations',
      vus: 20,
      iterations: 250,
      maxDuration: '2m',
    },
  },
};

export default function () {
  const row = users[(__VU - 1) % users.length];
  const headers = {
    'X-User': row.user,
    Authorization: `Bearer ${row.token}`,
  };

  const r1 = http.get('https://localhost:18443/ping', { headers });
  const sid = r1.json('session_id') || 'NONE';
  const m = MSG_RE.exec(r1.body);
  const msg = m ? m[1] : 'NONE';

  const r2 = http.get(
    `https://localhost:18443/echo?sid=${sid}&msg=${msg}&user=${row.user}`,
    { headers }
  );
  check(r2, {
    'echo has extracted sid': (r) => r.status === 200 && r.body.includes('sess-9981'),
  });
}
