# Benchmark Results — `blood-jmeter-poc` vs. Apache JMeter 5.6.3

## Test Environment

- **Host:** Ubuntu 22.04.5 LTS, x86_64, 8 logical CPUs, ~31 GiB RAM
- **Blood:** `0.0.19` (Clang/LLVM 18.1.8)
- **JMeter:** Apache JMeter `5.6.3` on OpenJDK `17.0.21` (`-Xms1g -Xmx1g`, default G1GC)
- **Target servers:** 4-worker clustered Node.js HTTP/1.1 (`127.0.0.1:18080`) and HTTPS/TLS 1.3 (`127.0.0.1:18443`) keep-alive servers returning JSON (`{"status":"ok","msg":"pong","session_id":"sess-9981"}`)
- **Measurement:** `/usr/bin/time -v` for wall time (including process startup), peak RSS, and user+sys CPU; JTL CSV parsed with Python for exact p50/p95/p99/max; Blood also reports sub-millisecond streaming `Kll` quantiles.

## 1. Plain HTTP/1.1 Benchmarks (0 errors, `.jtl` enabled)

| Scenario | Runner | Throughput | Wall time | Peak RSS | CPU (user+sys) | JTL p50 / p95 / p99 / max | Blood KLL p50 / p95 / p99 |
|---|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers)** | **137,332 req/s** | **0.37 s** | **10.6 MB** | **0.85 s** | **0 / 1 / 3 / 10 ms** | 0.20 / 1.34 / 4.15 ms |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 threads) | 37,369 req/s | 3.44 s | 792 MB | 11.78 s | 1 / 3 / 6 / 45 ms | — |
| 200 VUs x 1,000 loops (200k) | **Blood POC (4 workers)** | **235,248 req/s** | **0.89 s** | **29.6 MB** | **2.95 s** | **0 / 1 / 1 / 46 ms** | 0.67 / 1.33 / 1.82 ms |
| 200 VUs x 1,000 loops (200k) | JMeter 5.6.3 (200 threads) | 77,310 req/s | 4.73 s | 821 MB | 18.34 s | 2 / 5 / 8 / 151 ms | — |

Connection reuse (Blood): 50k run = 50 dials / 49,950 reuses; 200k run = 200 dials / 199,800 reuses.

## 2. HTTPS / TLS 1.3 Benchmarks (0 errors, `.jtl` enabled)

Local ECDSA P-256 CA + localhost certificate (`DNS:localhost,IP:127.0.0.1`), TLS 1.3 enforced on the server, Blood verifying against `--ca-cert certs/ca.crt`.

| Scenario | Runner | Throughput | Wall time | Peak RSS | CPU (user+sys) | JTL p50 / p95 / p99 / max | Blood KLL p50 / p95 / p99 |
|---|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers)** | **52,627 req/s** | **0.96 s** | **13.5 MB** | **3.07 s** | **0 / 1 / 3 / 15 ms** | 0.80 / 1.69 / 4.36 ms |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 threads) | 23,776 req/s | 4.49 s | 831 MB | 16.94 s | 1 / 4 / 6 / 405 ms | — |
| 200 VUs x 500 loops (100k) | **Blood POC (4 workers)** | **57,284 req/s** | **1.76 s** | **23.5 MB** | **5.83 s** | **3 / 4 / 9 / 63 ms** | 3.17 / 4.98 / 9.57 ms |
| 200 VUs x 500 loops (100k) | JMeter 5.6.3 (200 threads) | 28,885 req/s | 5.61 s | 854 MB | 26.77 s | 3 / 11 / 22 / 1,070 ms | — |

Connection reuse (Blood): 50k run = 50 TLS handshakes / 49,950 reuses; 100k run = 200 TLS handshakes / 99,800 reuses.

## 3. Dynamic Plan E2E Verification (`bench_dynamic.jmx` over TLS 1.3)

Plan combines:
- `CSVDataSet` (`users.csv`: `user`, `token`)
- `HeaderManager` (`X-User: ${user}`, `Authorization: Bearer ${token}`)
- Sampler 1 (`GET /ping`) -> `JSONPostProcessor` (`$.session_id` -> `sid`) + `RegexExtractor` (`"msg":"([^"]+)"` -> `msg`)
- Sampler 2 (`GET /echo?sid=${sid}&msg=${msg}&user=${user}`) + `ResponseAssertion` (`sess-9981`)
- `ConstantThroughputTimer` (`300000.0` req/min = **5,000 req/s**)

Blood POC result (20 VUs x 250 loops x 2 samplers = 10,000 requests):
- **Samples:** 10,000 (`ok=10000`, `err=0`)
- **Extracted values:** 10,000
- **Throughput:** `5,010.41 req/s` in `2.00 s` (target: `5,000 req/s`)
- **Peak RSS:** `7.7 MB`
- **CPU (user+sys):** `1.40 s`
- **KLL latency:** p50 `0.09 ms`, p95 `0.58 ms`, p99 `2.12 ms`, max `26.93 ms`

## Sample JTL Artifacts

First 50 samples from each Blood run are checked into this directory:
- `sample_blood_http.jtl`
- `sample_blood_https.jtl`
- `sample_blood_dynamic.jtl`
