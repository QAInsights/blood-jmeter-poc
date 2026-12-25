# Benchmark Results — `Oximeter` (Blood) vs. k6 v2.4.0 vs. Apache JMeter 5.6.3

## Test Environment

- **Host:** Ubuntu 22.04.5 LTS, x86_64, 8 logical CPUs, ~31 GiB RAM
- **Blood:** `0.0.19` (Clang/LLVM 18.1.8)
- **k6:** `v2.4.0` (`go1.26.11`, `linux/amd64`), run with `--quiet --summary-trend-stats="min,avg,med,p(90),p(95),p(99),max"` and `SSL_CERT_FILE=certs/ca.crt` for HTTPS
- **JMeter:** Apache JMeter `5.6.3` on OpenJDK `17.0.21` (`-Xms1g -Xmx1g`, default G1GC)
- **Target servers:** 4-worker clustered Node.js HTTP/1.1 (`127.0.0.1:18080`) and HTTPS/TLS 1.3 (`127.0.0.1:18443`) keep-alive servers returning JSON (`{"status":"ok","msg":"pong","session_id":"sess-9981"}`)
- **Measurement:** `/usr/bin/time -v` for wall time (including process startup), peak RSS, and user+sys CPU; JTL CSV parsed with Python for Blood/JMeter; k6 native trend summary for k6.

## 1. Plain HTTP/1.1 Benchmarks (0 errors)

| Scenario | Runner | Throughput | Wall time | Peak RSS | CPU (user+sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers)** | **137,332 req/s** | **0.37 s** | **10.6 MB** | **0.85 s** | 0.20 / 1.34 / 4.15 / 10 ms (KLL; JTL 0/1/3/10 ms) |
| 50 VUs x 1,000 loops (50k) | k6 v2.4.0 (50 VUs) | 66,420 req/s | 0.85 s | 120 MB | 3.42 s | 0.31 / 2.45 / 4.39 / 19.8 ms |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 threads) | 37,369 req/s | 3.44 s | 792 MB | 11.78 s | 1 / 3 / 6 / 45 ms |
| 200 VUs x 1,000 loops (200k) | **Blood POC (4 workers)** | **235,248 req/s** | **0.89 s** | **29.6 MB** | **2.95 s** | 0.67 / 1.33 / 1.82 / 46 ms (KLL; JTL 0/1/1/46 ms) |
| 200 VUs x 1,000 loops (200k) | k6 v2.4.0 (200 VUs) | 82,641 req/s | 2.56 s | 185 MB | 13.84 s | 1.19 / 6.05 / 11.09 / 33.5 ms |
| 200 VUs x 1,000 loops (200k) | JMeter 5.6.3 (200 threads) | 77,310 req/s | 4.73 s | 821 MB | 18.34 s | 2 / 5 / 8 / 151 ms |

Connection reuse (Blood): 50k run = 50 dials / 49,950 reuses; 200k run = 200 dials / 199,800 reuses.

## 2. HTTPS / TLS 1.3 Benchmarks (0 errors)

Local ECDSA P-256 CA + localhost certificate (`DNS:localhost,IP:127.0.0.1`), TLS 1.3 enforced on the server, both Blood (`--ca-cert certs/ca.crt`) and k6 (`SSL_CERT_FILE=certs/ca.crt`) verifying the local CA.

| Scenario | Runner | Throughput | Wall time | Peak RSS | CPU (user+sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **k6 v2.4.0 (50 VUs)** | **56,160 req/s** | 0.99 s | 116 MB | 3.98 s | 0.39 / 2.74 / 4.79 / 15.8 ms |
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers)** | 52,627 req/s | **0.96 s** | **13.5 MB** | **3.07 s** | 0.80 / 1.69 / 4.36 / 15.2 ms (KLL; JTL 0/1/3/15 ms) |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 threads) | 23,776 req/s | 4.49 s | 831 MB | 16.94 s | 1 / 4 / 6 / 405 ms |
| 200 VUs x 500 loops (100k) | **k6 v2.4.0 (200 VUs)** | **75,505 req/s** | **1.44 s** | 183 MB | 7.10 s | 1.22 / 6.52 / 12.83 / 37.4 ms |
| 200 VUs x 500 loops (100k) | **Blood POC (4 workers)** | 57,284 req/s | 1.76 s | **23.5 MB** | **5.83 s** | 3.17 / 4.98 / 9.57 / 63.6 ms (KLL; JTL 3/4/9/63 ms) |
| 200 VUs x 500 loops (100k) | JMeter 5.6.3 (200 threads) | 28,885 req/s | 5.61 s | 854 MB | 26.77 s | 3 / 11 / 22 / 1,070 ms |

Connection reuse (Blood): 50k run = 50 TLS handshakes / 49,950 reuses; 100k run = 200 TLS handshakes / 99,800 reuses.

## 3. Dynamic Plan E2E Verification (`bench_dynamic.jmx` / `k6/bench_dynamic.js` over TLS 1.3)

Plan combines:
- `CSVDataSet` (`users.csv`: `user`, `token`)
- Headers (`X-User: ${user}`, `Authorization: Bearer ${token}`)
- Sampler 1 (`GET /ping`) -> JSON `session_id` + Regex `"msg":"([^"]+)"`
- Sampler 2 (`GET /echo?sid=${sid}&msg=${msg}&user=${user}`) + response check (`sess-9981`)
- Rate limit: **5,000 req/s** (`ConstantThroughputTimer` in JMX / `--rps 5000` in k6)

20 VUs x 250 loops x 2 samplers = 10,000 requests (0 errors):

| Runner | Throughput | Wall time | Peak RSS | CPU (user+sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|
| **Blood POC (4 workers)** | **5,010 req/s** | **2.00 s** | **7.7 MB** | **1.40 s** | 0.09 / 0.58 / 2.12 / 26.9 ms |
| **k6 v2.4.0 (20 VUs, `--rps 5000`)** | 4,984 req/s | 2.10 s | 54.9 MB | 1.72 s | 0.20 / 0.51 / 0.67 / 8.6 ms |

## Key Takeaways

- **Plain HTTP:** Blood is **2x–2.85x faster than k6** (235k vs 83k req/s at 200 VUs) with **6x–11x less RAM** and **4x–4.7x less CPU**, avoiding k6's per-VU Goja JS VM overhead.
- **HTTPS (TLS 1.3):** **k6 leads Blood on peak TLS throughput** at 200 VUs (75.5k vs 57.3k req/s) thanks to Go's assembly-accelerated `crypto/tls` scaling across all 8 cores, while Blood still uses **~8x less RAM** and **~18–23% less CPU**. Both significantly outperform JMeter.
- **Dynamic 5,000 RPS cap:** Both hold the 5,000 RPS ceiling cleanly (`5,010` vs `4,984` req/s); Blood uses **7x less RAM** while k6 posts tighter p99/max tail latency.

## Sample JTL Artifacts

First 50 samples from each Blood run are checked into this directory:
- `sample_blood_http.jtl`
- `sample_blood_https.jtl`
- `sample_blood_dynamic.jtl`
