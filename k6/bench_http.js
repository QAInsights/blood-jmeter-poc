import http from 'k6/http';
import { check } from 'k6';

const VUS = Number(__ENV.VUS || 50);
const ITERS = Number(__ENV.ITERS || 1000);

export const options = {
  scenarios: {
    bench: {
      executor: 'per-vu-iterations',
      vus: VUS,
      iterations: ITERS,
      maxDuration: '5m',
    },
  },
};

const PARAMS = {
  headers: { 'X-Bench': 'blood' },
};

export default function () {
  const res = http.get('http://127.0.0.1:18080/ping', PARAMS);
  check(res, {
    'status 200 and ok': (r) => r.status === 200 && r.body.includes('ok'),
  });
}
