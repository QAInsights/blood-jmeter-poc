#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JMETER_BIN="${JMETER_BIN:-jmeter}"
K6_BIN="${K6_BIN:-k6}"
WORKERS="${WORKERS:-4}"

cd "$ROOT_DIR"

if [[ ! -x "$ROOT_DIR/blood-jmeter" ]]; then
  echo "Building blood-jmeter..."
  blood build blood_jmeter.main -o "$ROOT_DIR/blood-jmeter"
fi

if [[ ! -f "$ROOT_DIR/certs/ca.crt" || ! -f "$ROOT_DIR/certs/server.crt" ]]; then
  "$ROOT_DIR/scripts/gen-certs.sh"
fi

cleanup() {
  [[ -n "${HTTP_PID:-}" ]] && kill "$HTTP_PID" 2>/dev/null || true
  [[ -n "${HTTPS_PID:-}" ]] && kill "$HTTPS_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "=== Starting local HTTP & HTTPS target servers ==="
node "$ROOT_DIR/bench_server.mjs" > /tmp/bench_http_server.log 2>&1 &
HTTP_PID=$!
node "$ROOT_DIR/bench_https_server.mjs" > /tmp/bench_https_server.log 2>&1 &
HTTPS_PID=$!
sleep 1

echo ""
echo "=== 1. Plain HTTP: 50 VUs x 1,000 loops (50k) ==="
/usr/bin/time -v ./blood-jmeter bench.jmx --jtl /tmp/blood_50k.jtl --workers "$WORKERS"
if command -v "$K6_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$K6_BIN" run --quiet --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max" -e VUS=50 -e ITERS=1000 k6/bench_http.js
fi
if command -v "$JMETER_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$JMETER_BIN" -n -t bench.jmx -l /tmp/jmeter_50k.jtl
fi

echo ""
echo "=== 2. Plain HTTP: 200 VUs x 1,000 loops (200k) ==="
/usr/bin/time -v ./blood-jmeter bench_200vu.jmx --jtl /tmp/blood_200k.jtl --workers "$WORKERS"
if command -v "$K6_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$K6_BIN" run --quiet --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max" -e VUS=200 -e ITERS=1000 k6/bench_http.js
fi
if command -v "$JMETER_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$JMETER_BIN" -n -t bench_200vu.jmx -l /tmp/jmeter_200k.jtl
fi

echo ""
echo "=== 3. Dynamic Plan (CSV + JSON/Regex Extractors + 5,000 RPS cap over TLS 1.3) ==="
/usr/bin/time -v ./blood-jmeter bench_dynamic.jmx --ca-cert certs/ca.crt --jtl /tmp/blood_dyn.jtl --workers "$WORKERS"
if command -v "$K6_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v env SSL_CERT_FILE="$ROOT_DIR/certs/ca.crt" "$K6_BIN" run --quiet --rps 5000 --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max" k6/bench_dynamic.js
fi

echo ""
echo "=== 4. HTTPS (TLS 1.3): 50 VUs x 1,000 loops (50k) ==="
/usr/bin/time -v ./blood-jmeter bench_https.jmx --ca-cert certs/ca.crt --jtl /tmp/blood_https_50k.jtl --workers "$WORKERS"
if command -v "$K6_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v env SSL_CERT_FILE="$ROOT_DIR/certs/ca.crt" "$K6_BIN" run --quiet --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max" -e VUS=50 -e ITERS=1000 k6/bench_https.js
fi
if command -v "$JMETER_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$JMETER_BIN" -n -t bench_https.jmx -l /tmp/jmeter_https_50k.jtl
fi

echo ""
echo "=== 5. HTTPS (TLS 1.3): 200 VUs x 500 loops (100k) ==="
/usr/bin/time -v ./blood-jmeter bench_https_200vu.jmx --ca-cert certs/ca.crt --jtl /tmp/blood_https_100k.jtl --workers "$WORKERS"
if command -v "$K6_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v env SSL_CERT_FILE="$ROOT_DIR/certs/ca.crt" "$K6_BIN" run --quiet --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max" -e VUS=200 -e ITERS=500 k6/bench_https.js
fi
if command -v "$JMETER_BIN" >/dev/null 2>&1; then
  /usr/bin/time -v "$JMETER_BIN" -n -t bench_https_200vu.jmx -l /tmp/jmeter_https_100k.jtl
fi
