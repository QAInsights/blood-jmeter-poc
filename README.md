# Oximeter

**Oximeter** is a proof-of-concept **JMeter `.jmx` load-test runner** written in [Blood](https://github.com/anomalyco/blood) to measure your system's vitals under load.

Standard Apache JMeter `.jmx` test plans stay the input, standard `.jtl` CSV stays the output, and Blood replaces the JVM as the execution runtime using worker-sharded, non-blocking HTTP/TLS reactors (`http.ClientReactorCore`) instead of 1 OS thread per virtual user.

## Why this POC?

| Dimension | Apache JMeter (JVM) | `oximeter` (Blood) |
|---|---|---|
| Input / Output | `.jmx` -> `.jtl` | `.jmx` -> `.jtl` (compatible CSV columns) |
| Concurrency model | 1 OS thread per virtual user (blocking I/O) | `std.tasks.PoolTasks` (thread-per-core workers) driving non-blocking `http.ClientReactorCore` |
| Memory & GC | JVM heap + GC pauses | Native binary, no GC, compile-time ownership |
| Quantiles | Post-processed / buffered | Streaming `pkg/sketch` (`Kll`) + `.jtl` output |
| Rate limiting | `ConstantThroughputTimer` | Lock-free GCRA `pkg/ratelimit.AtomicLimiter` |

## Supported JMeter Elements

- `TestPlan`
- `ThreadGroup` (`num_threads`, `LoopController.loops`, `ramp_time`)
- `HTTPSamplerProxy` (`protocol`, `domain`, `port`, `path`, `method`, HTTP/1.1 keep-alive, HTTP & HTTPS/TLS 1.3)
- `HeaderManager` (static headers and `${variable}` interpolation)
- `ResponseAssertion` (substring match on response body)
- `CSVDataSet` (`filename`, `variableNames`, `ignoreFirstLine` via `pkg/csv`)
- `JSONPostProcessor` (`$.a.b[0].c` JSONPath extraction via `std.json.Cursor`)
- `RegexExtractor` (`$1$` capture group extraction via `pkg/regex`)
- `ConstantThroughputTimer` (requests/min converted to target RPS via `pkg/ratelimit.AtomicLimiter`)

## Benchmark Results (vs. k6 v2.4.0 & Apache JMeter 5.6.3)

Measured on an 8-core Ubuntu 22.04 VM (x86_64, 31 GiB RAM, Blood 0.0.19, Clang 18.1.8, k6 v2.4.0 / Go 1.26.11, Apache JMeter 5.6.3 / OpenJDK 17.0.21) against a 4-worker local Node.js keep-alive target server. All runs produced **0 errors**.

### Plain HTTP/1.1 (`127.0.0.1:18080`)

| Scenario | Runner | Throughput | Wall time (incl. startup) | Peak RSS | CPU (user + sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers)** | **137,332 req/s** | **0.37 s** | **10.6 MB** | **0.85 s** | **0.20 / 1.34 / 4.15 / 10 ms** |
| 50 VUs x 1,000 loops (50k) | k6 v2.4.0 (50 VUs) | 66,420 req/s | 0.85 s | 120 MB | 3.42 s | 0.31 / 2.45 / 4.39 / 19.8 ms |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 JVM threads) | 37,369 req/s | 3.44 s | 792 MB | 11.78 s | 1 / 3 / 6 / 45 ms |
| 200 VUs x 1,000 loops (200k) | **Blood POC (4 workers)** | **235,248 req/s** | **0.89 s** | **29.6 MB** | **2.95 s** | **0.67 / 1.33 / 1.82 / 46 ms** |
| 200 VUs x 1,000 loops (200k) | k6 v2.4.0 (200 VUs) | 82,641 req/s | 2.56 s | 185 MB | 13.84 s | 1.19 / 6.05 / 11.09 / 33.5 ms |
| 200 VUs x 1,000 loops (200k) | JMeter 5.6.3 (200 JVM threads) | 77,310 req/s | 4.73 s | 821 MB | 18.34 s | 2 / 5 / 8 / 151 ms |

### HTTPS / TLS 1.3 (`localhost:18443`, custom CA verification)

| Scenario | Runner | Throughput | Wall time (incl. startup) | Peak RSS | CPU (user + sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|---|
| 50 VUs x 1,000 loops (50k) | **k6 v2.4.0 (50 VUs, CA verified)** | **56,160 req/s** | 0.99 s | 116 MB | 3.98 s | 0.39 / 2.74 / 4.79 / 15.8 ms |
| 50 VUs x 1,000 loops (50k) | **Blood POC (4 workers, CA verified)** | 52,627 req/s | **0.96 s** | **13.5 MB** | **3.07 s** | 0.80 / 1.69 / 4.36 / 15.2 ms |
| 50 VUs x 1,000 loops (50k) | JMeter 5.6.3 (50 JVM threads) | 23,776 req/s | 4.49 s | 831 MB | 16.94 s | 1 / 4 / 6 / 405 ms |
| 200 VUs x 500 loops (100k) | **k6 v2.4.0 (200 VUs, CA verified)** | **75,505 req/s** | **1.44 s** | 183 MB | 7.10 s | 1.22 / 6.52 / 12.83 / 37.4 ms |
| 200 VUs x 500 loops (100k) | **Blood POC (4 workers, CA verified)** | 57,284 req/s | 1.76 s | **23.5 MB** | **5.83 s** | 3.17 / 4.98 / 9.57 / 63.6 ms |
| 200 VUs x 500 loops (100k) | JMeter 5.6.3 (200 JVM threads) | 28,885 req/s | 5.61 s | 854 MB | 26.77 s | 3 / 11 / 22 / 1,070 ms |

### Dynamic Plan E2E (`bench_dynamic.jmx` / `k6/bench_dynamic.js` over TLS 1.3)

20 VUs x 250 loops x 2 chained samplers (`CSVDataSet` -> JSON + Regex extraction -> chained `/echo` request + 5,000 RPS cap = 10,000 requests, 0 errors):

| Runner | Throughput | Wall time | Peak RSS | CPU (user + sys) | p50 / p95 / p99 / max |
|---|---|---|---|---|---|
| **Blood POC (4 workers)** | **5,010 req/s** | **2.00 s** | **7.7 MB** | **1.40 s** | 0.09 / 0.58 / 2.12 / 26.9 ms |
| **k6 v2.4.0 (20 VUs, `--rps 5000`)** | 4,984 req/s | 2.10 s | 54.9 MB | 1.72 s | 0.20 / 0.51 / 0.67 / 8.6 ms |

### Key Takeaways

- **Plain HTTP:** Blood is **2x–2.85x faster than k6** (235k vs 83k req/s at 200 VUs) with **6x–11x less RAM** and **4x–4.7x less CPU**, avoiding k6's per-VU Goja JS VM overhead.
- **HTTPS (TLS 1.3):** **k6 leads Blood on peak TLS throughput** at 200 VUs (75.5k vs 57.3k req/s) thanks to Go's assembly-accelerated `crypto/tls` scaling across all 8 cores, while Blood still uses **~8x less RAM** and **~18–23% less CPU**. Both significantly outperform JMeter.
- **Dynamic 5,000 RPS cap:** Both hold the 5,000 RPS ceiling cleanly (`5,010` vs `4,984` req/s); Blood uses **7x less RAM** while k6 posts tighter p99/max tail latency.

Full methodology, KLL vs. JTL percentiles, and sample `.jtl` artifacts live in [`results/BENCHMARK_RESULTS.md`](results/BENCHMARK_RESULTS.md).

## Quickstart

### Prerequisites
- [Blood](https://github.com/anomalyco/blood) (`blood` CLI, tested with `0.0.19`) + Clang/LLVM 18+
- Node.js 18+ (for the local benchmark target servers)
- OpenSSL (to generate local TLS certs for HTTPS benchmarks)
- Optional: [k6](https://k6.io/) (tested with `v2.4.0`) and Apache JMeter `5.6.3` (for 3-way comparisons)

### Build & Test

```bash
blood check
blood test
blood build oximeter.main -o oximeter
```

### Usage

```text
usage: oximeter <plan.jmx> [--jtl out.jtl] [--threads N] [--loops N] [--workers N] [--rps N] [--ca-cert path.pem]
```

### Run Locally

```bash
# 1. Plain HTTP benchmark (Blood & k6)
node bench_server.mjs &
./oximeter bench.jmx --jtl out_http.jtl --workers 4
k6 run -e VUS=50 -e ITERS=1000 k6/bench_http.js

# 2. Generate local CA & localhost cert, then run HTTPS (TLS 1.3)
./scripts/gen-certs.sh
node bench_https_server.mjs &
./oximeter bench_https.jmx --ca-cert certs/ca.crt --jtl out_https.jtl --workers 4
SSL_CERT_FILE="$PWD/certs/ca.crt" k6 run -e VUS=50 -e ITERS=1000 k6/bench_https.js

# 3. Run dynamic plan (CSV + JSON/Regex extractors + 5,000 RPS cap over TLS 1.3)
./oximeter bench_dynamic.jmx --ca-cert certs/ca.crt --jtl out_dyn.jtl --workers 4
SSL_CERT_FILE="$PWD/certs/ca.crt" k6 run --rps 5000 k6/bench_dynamic.js

# Or run the full 3-way benchmark suite (set JMETER_BIN / K6_BIN if not on PATH)
./scripts/run-benchmarks.sh
```

## Project Layout

```text
.
├── package.blood            # Blood package manifest & capability grants
├── package.lock             # Locked Blood dependency graph
├── main.blood               # CLI entrypoint & argument parsing
├── jmx.blood                # Streaming XML parser for JMeter .jmx plans
├── jmx_tests.blood          # Unit tests for .jmx parser
├── extract.blood            # CSVDataSet, ${var} interpolation, JSONPath & regex extractors
├── extract_tests.blood      # Unit tests for CSV, interpolation, JSON & regex helpers
├── runner.blood             # Worker-sharded HTTP/TLS reactor, KLL quantiles, RPS limiter, JTL writer
├── bench.jmx                # Plain HTTP 50 VU x 1,000 loop test plan
├── bench_200vu.jmx          # Plain HTTP 200 VU x 1,000 loop test plan
├── bench_https.jmx          # HTTPS 50 VU x 1,000 loop test plan
├── bench_https_200vu.jmx    # HTTPS 200 VU x 500 loop test plan
├── bench_dynamic.jmx        # Dynamic CSV + JSON/Regex extractors + 5,000 RPS plan
├── users.csv                # Sample CSVDataSet input
├── bench_server.mjs         # 4-worker Node.js HTTP/1.1 keep-alive target server
├── bench_https_server.mjs   # 4-worker Node.js HTTPS/TLS 1.3 keep-alive target server
├── k6/
│   ├── bench_http.js        # Equivalent k6 HTTP benchmark script
│   ├── bench_https.js       # Equivalent k6 HTTPS (TLS 1.3) benchmark script
│   └── bench_dynamic.js     # Equivalent k6 CSV + JSON/Regex + 5,000 RPS script
├── scripts/
│   ├── gen-certs.sh         # Generates local ECDSA P-256 CA and localhost server cert
│   └── run-benchmarks.sh    # Runs the HTTP, dynamic, and HTTPS benchmark suite
└── results/
    ├── BENCHMARK_RESULTS.md # Detailed benchmark report & caveats
    ├── sample_blood_http.jtl
    ├── sample_blood_https.jtl
    └── sample_blood_dynamic.jtl
```

## Fair Caveats & Limitations

- **Blood is early pre-alpha:** Expect language/stdlib breaking changes before 1.0, and **Blood's `pkg/tls` is unaudited** — suitable for POCs and benchmarks, not production security guarantees.
- **Subset of JMeter:** Supports core HTTP/HTTPS test plans, CSV, JSON/Regex extractors, assertions, and throughput pacing. It does **not** support JSR223/Groovy scripts, BeanShell, or third-party Java JMeter plugins.
- **Keep-alive reuse:** Both HTTP and HTTPS benchmarks used keep-alive connections (50 or 200 initial handshakes). Handshake-heavy workloads without keep-alive will stress pure-Blood TLS crypto much harder than OpenSSL/JSSE.
- **JTL buffering:** The POC currently buffers JTL rows in memory per worker before writing to disk; streaming JTL writes would reduce peak RSS even further on very large runs.

## License

MIT — see [LICENSE](LICENSE).
