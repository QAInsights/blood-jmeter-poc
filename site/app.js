import { attachGlobalClicks, isMuted, playSfx, toggleMuted } from "./sfx.js";

const REPO_URL = "https://github.com/QAInsights/oximeter";

const INSTALL_MODES = {
  agent: {
    label: "Copy the setup prompt for a coding agent",
    lines: [
      `Clone Oximeter from ${REPO_URL}, run blood check && blood test, build oximeter, and benchmark bench_dynamic.jmx.`,
    ],
  },
  terminal: {
    label: "Copy the terminal build and run commands",
    lines: [
      `git clone ${REPO_URL}.git && cd oximeter`,
      `blood check && blood test`,
      `blood build oximeter.main -o oximeter`,
      `./oximeter bench.jmx --jtl out.jtl --workers 4`,
    ],
  },
};

const BENCH_SUITES = {
  http: {
    stamp: "2.85×",
    headline: "faster than k6 at 200 VUs on plain HTTP/1.1 — and 3.04× faster than Apache JMeter 5.6.3.",
    rivalTag: "plain HTTP/1.1 · 127.0.0.1:18080 · 0 errors",
    workloadCol: "scenario (vs rival)",
    bloodCol: "oximeter",
    rivalCol: "rival",
    note: "4-worker Blood reactor vs k6 v2.4.0 (Goja JS VMs) and Apache JMeter 5.6.3 (OpenJDK 17, 1 thread/VU). Higher req/s is better; bar shows rival share of Oximeter throughput.",
    rows: [
      { label: "200 VUs × 1k vs k6", sub: "200,000 reqs · 0.89 s wall", frac: 0.351, gain: "2.85× faster", blood: "235,248/s", rival: "82,641/s" },
      { label: "200 VUs × 1k vs JMeter", sub: "200,000 reqs · 29.6 MB RSS", frac: 0.329, gain: "3.04× faster", blood: "235,248/s", rival: "77,310/s" },
      { label: "50 VUs × 1k vs k6", sub: "50,000 reqs · 0.37 s wall", frac: 0.484, gain: "2.07× faster", blood: "137,332/s", rival: "66,420/s" },
      { label: "50 VUs × 1k vs JMeter", sub: "50,000 reqs · 10.6 MB RSS", frac: 0.272, gain: "3.68× faster", blood: "137,332/s", rival: "37,369/s" },
    ],
  },
  tls: {
    stamp: "2.21×",
    headline: "faster than JMeter on verified TLS 1.3 — while k6 leads at 200 VUs via Go's assembly crypto/tls.",
    rivalTag: "HTTPS / TLS 1.3 · custom CA verified · 0 errors",
    workloadCol: "scenario (vs rival)",
    bloodCol: "oximeter",
    rivalCol: "rival",
    note: "Honest trade-off: Blood's pure-Blood pkg/tls is early pre-alpha and unaudited. At 200 VUs k6 reaches 75,505 req/s across 8 cores, while Oximeter uses 8× less RAM (23.5 MB vs 183 MB).",
    rows: [
      { label: "50 VUs × 1k vs JMeter", sub: "50,000 HTTPS · 0.96 s wall", frac: 0.452, gain: "2.21× faster", blood: "52,627/s", rival: "23,776/s" },
      { label: "200 VUs × 500 vs JMeter", sub: "100,000 HTTPS · 1.76 s wall", frac: 0.504, gain: "1.98× faster", blood: "57,284/s", rival: "28,885/s" },
      { label: "50 VUs × 1k vs k6", sub: "50,000 HTTPS · CA verified", frac: 0.937, gain: "0.94× (k6)", blood: "52,627/s", rival: "56,160/s", rivalLead: true },
      { label: "200 VUs × 500 vs k6", sub: "100,000 HTTPS · Go asm TLS", frac: 0.759, gain: "0.76× (k6)", blood: "57,284/s", rival: "75,505/s", rivalLead: true },
    ],
  },
  ram: {
    stamp: "74.7×",
    headline: "less peak RAM than Apache JMeter 5.6.3 — and 6× to 11× less RAM than k6 v2.4.0.",
    rivalTag: "peak RSS (/usr/bin/time -v) · lower is better",
    workloadCol: "scenario (vs rival)",
    bloodCol: "oximeter",
    rivalCol: "rival",
    note: "Native LLVM binary with compile-time ownership and zero garbage collector. Bar shows Oximeter's share of rival memory footprint.",
    rows: [
      { label: "HTTP 50 VUs vs JMeter", sub: "10.6 MB vs 792 MB RSS", frac: 0.013, gain: "74.7× smaller", blood: "10.6 MB", rival: "792 MB" },
      { label: "TLS 1.3 50 VUs vs JMeter", sub: "13.5 MB vs 831 MB RSS", frac: 0.016, gain: "61.6× smaller", blood: "13.5 MB", rival: "831 MB" },
      { label: "TLS 1.3 200 VUs vs JMeter", sub: "23.5 MB vs 854 MB RSS", frac: 0.028, gain: "36.3× smaller", blood: "23.5 MB", rival: "854 MB" },
      { label: "HTTP 50 VUs vs k6", sub: "10.6 MB vs 120 MB RSS", frac: 0.088, gain: "11.3× smaller", blood: "10.6 MB", rival: "120 MB" },
      { label: "TLS 1.3 200 VUs vs k6", sub: "23.5 MB vs 183 MB RSS", frac: 0.128, gain: "7.8× smaller", blood: "23.5 MB", rival: "183 MB" },
    ],
  },
  dynamic: {
    stamp: "7.13×",
    headline: "less RAM than k6 on a 5,000 RPS paced dynamic plan with CSV, JSONPath, and Regex over TLS 1.3.",
    rivalTag: "20 VUs × 250 loops × 2 samplers · 10,000 reqs · 0 errors",
    workloadCol: "metric (oximeter vs k6)",
    bloodCol: "oximeter",
    rivalCol: "k6 v2.4.0",
    note: "Both runners held the 5,000 RPS cap cleanly (5,010 vs 4,984 req/s). k6 posted tighter p99/max tail latency (0.67 ms / 8.6 ms vs 2.12 ms / 26.9 ms).",
    rows: [
      { label: "Peak RSS memory", sub: "CSVDataSet + JSON + Regex", frac: 0.14, gain: "7.13× smaller", blood: "7.7 MB", rival: "54.9 MB" },
      { label: "CPU time (user + sys)", sub: "AtomicLimiter GCRA pacing", frac: 0.814, gain: "1.23× lower", blood: "1.40 s", rival: "1.72 s" },
      { label: "Wall time (incl. startup)", sub: "10,000 chained TLS samples", frac: 0.952, gain: "1.05× faster", blood: "2.00 s", rival: "2.10 s" },
      { label: "p50 median latency", sub: "streaming KLL quantiles", frac: 0.45, gain: "2.22× lower", blood: "0.09 ms", rival: "0.20 ms" },
    ],
  },
};

const JMX_TABS = {
  jmx: {
    file: "bench_dynamic.jmx",
    meta: "standard Apache JMeter 5.6.3 XML",
    html: `<span class="tk-tag">&lt;ThreadGroup</span> <span class="tk-k">testname</span>=<span class="tk-s">"Dynamic API Users"</span><span class="tk-tag">&gt;</span>
  <span class="tk-tag">&lt;stringProp</span> <span class="tk-k">name</span>=<span class="tk-s">"ThreadGroup.num_threads"</span><span class="tk-tag">&gt;</span><span class="tk-n">20</span><span class="tk-tag">&lt;/stringProp&gt;</span>
  <span class="tk-tag">&lt;stringProp</span> <span class="tk-k">name</span>=<span class="tk-s">"LoopController.loops"</span><span class="tk-tag">&gt;</span><span class="tk-n">250</span><span class="tk-tag">&lt;/stringProp&gt;</span>
<span class="tk-tag">&lt;/ThreadGroup&gt;</span>

<span class="tk-c">&lt;!-- CSV variables + chained JSON/Regex extractors + 5,000 RPS cap --&gt;</span>
<span class="tk-tag">&lt;CSVDataSet</span> <span class="tk-k">testname</span>=<span class="tk-s">"Users CSV"</span><span class="tk-tag">&gt;</span>
  <span class="tk-tag">&lt;stringProp</span> <span class="tk-k">name</span>=<span class="tk-s">"filename"</span><span class="tk-tag">&gt;</span>users.csv<span class="tk-tag">&lt;/stringProp&gt;</span>
<span class="tk-tag">&lt;/CSVDataSet&gt;</span>
<span class="tk-tag">&lt;JSONPostProcessor</span> <span class="tk-k">testname</span>=<span class="tk-s">"Extract Session"</span><span class="tk-tag">&gt;</span>
  <span class="tk-tag">&lt;stringProp</span> <span class="tk-k">name</span>=<span class="tk-s">"JSONPostProcessor.referenceNames"</span><span class="tk-tag">&gt;</span>sid<span class="tk-tag">&lt;/stringProp&gt;</span>
  <span class="tk-tag">&lt;stringProp</span> <span class="tk-k">name</span>=<span class="tk-s">"JSONPostProcessor.jsonPathExprs"</span><span class="tk-tag">&gt;</span>$.session_id<span class="tk-tag">&lt;/stringProp&gt;</span>
<span class="tk-tag">&lt;/JSONPostProcessor&gt;</span>
<span class="tk-tag">&lt;ConstantThroughputTimer</span> <span class="tk-k">testname</span>=<span class="tk-s">"5000 RPS Cap"</span><span class="tk-tag">&gt;</span>
  <span class="tk-tag">&lt;doubleProp&gt;&lt;value&gt;</span><span class="tk-n">300000.0</span><span class="tk-tag">&lt;/value&gt;&lt;/doubleProp&gt;</span>
<span class="tk-tag">&lt;/ConstantThroughputTimer&gt;</span>`,
  },
  run: {
    file: "oximeter CLI output",
    meta: "0 errors · 7.7 MB peak RSS · TLS 1.3",
    html: `<span class="tk-c">$ ./oximeter bench_dynamic.jmx --ca-cert certs/ca.crt --jtl out_dyn.jtl --workers 4</span>

<span class="tk-k">oximeter</span> | plan=<span class="tk-s">"Dynamic TLS Plan"</span> vus=<span class="tk-n">20</span> loops=<span class="tk-n">250</span> samplers=<span class="tk-n">2</span> workers=<span class="tk-n">4</span> rps_cap=<span class="tk-n">5000</span>
samples=<span class="tk-n">10000</span> ok=<span class="tk-n">10000</span> err=<span class="tk-n">0</span> extracted=<span class="tk-n">10000</span>
elapsed=<span class="tk-n">2.00s</span> rps=<span class="tk-n">5010.41</span> dials=<span class="tk-n">20</span> reuses=<span class="tk-n">9980</span>
kll_ms  p50=<span class="tk-n">0.09</span> p90=<span class="tk-n">0.41</span> p95=<span class="tk-n">0.58</span> p99=<span class="tk-n">2.12</span> max=<span class="tk-n">26.90</span>
jtl     wrote <span class="tk-n">10000</span> rows -&gt; <span class="tk-s">out_dyn.jtl</span>`,
  },
  jtl: {
    file: "out_dyn.jtl",
    meta: "JMeter-compatible CSV log",
    html: `<span class="tk-k">timeStamp,elapsed,label,responseCode,responseMessage,threadName,dataType,success,failureMessage,bytes,sentBytes,grpThreads,allThreads,URL,Latency,IdleTime,Connect</span>
<span class="tk-n">1797976122401</span>,<span class="tk-n">1</span>,<span class="tk-s">GET /ping</span>,<span class="tk-n">200</span>,OK,worker-0-vu-0,text,<span class="tk-n">true</span>,,52,118,20,20,https://localhost:18443/ping,1,0,0
<span class="tk-n">1797976122402</span>,<span class="tk-n">0</span>,<span class="tk-s">GET /echo</span>,<span class="tk-n">200</span>,OK,worker-0-vu-0,text,<span class="tk-n">true</span>,,79,164,20,20,https://localhost:18443/echo?sid=sess-9981&amp;msg=pong&amp;user=alice,0,0,0
<span class="tk-n">1797976122402</span>,<span class="tk-n">0</span>,<span class="tk-s">GET /ping</span>,<span class="tk-n">200</span>,OK,worker-1-vu-5,text,<span class="tk-n">true</span>,,52,118,20,20,https://localhost:18443/ping,0,0,0`,
  },
};

const ARCH_PRESETS = {
  50: {
    vus: 50,
    perWorker: [13, 13, 12, 12],
    oxRps: "137,332/s",
    oxRss: "10.6 MB",
    oxReuse: "49,950",
    jmRps: "37,369/s",
    jmRss: "792 MB",
    jmThreads: "50 OS threads",
  },
  200: {
    vus: 200,
    perWorker: [50, 50, 50, 50],
    oxRps: "235,248/s",
    oxRss: "29.6 MB",
    oxReuse: "199,800",
    jmRps: "77,310/s",
    jmRss: "821 MB",
    jmThreads: "200 OS threads",
  },
};

function copyText(text, btn) {
  playSfx("copy");
  navigator.clipboard?.writeText(text).catch(() => {});
  const hint = btn.querySelector(".bs-copy");
  if (!hint) return;
  hint.textContent = "COPIED";
  hint.classList.add("is-copied");
  clearTimeout(btn._copyTimer);
  btn._copyTimer = setTimeout(() => {
    hint.textContent = "copy";
    hint.classList.remove("is-copied");
  }, 1400);
}

// 1. Hero Install Tabs
(function initInstall() {
  const tabs = document.querySelectorAll("[data-install-tab]");
  const cmdBtn = document.getElementById("install-cmd");
  const linesEl = document.getElementById("install-lines");
  let active = "agent";

  function render(mode) {
    active = mode;
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.installTab === mode)));
    const spec = INSTALL_MODES[mode];
    cmdBtn.setAttribute("aria-label", spec.label);
    linesEl.innerHTML = spec.lines
      .map((line) => {
        const formatted = line.replace(/(https:\S+)/g, '<span class="start-url">$1</span>');
        return `<span class="start-line">${formatted}</span>`;
      })
      .join("");
  }

  tabs.forEach((t) => t.addEventListener("click", () => render(t.dataset.installTab)));
  cmdBtn.addEventListener("click", () => copyText(INSTALL_MODES[active].lines.join("\n"), cmdBtn));
  render("agent");
})();

// 2. Benchmark ChartDeck
(function initBench() {
  const tabs = [...document.querySelectorAll("[data-bench-tab]")];
  const stampEl = document.getElementById("bench-stamp");
  const headlineEl = document.getElementById("bench-headline");
  const rivalTagEl = document.getElementById("bench-rival-tag");
  const headWorkload = document.getElementById("bench-col-workload");
  const headBlood = document.getElementById("bench-col-blood");
  const headRival = document.getElementById("bench-col-rival");
  const rowsEl = document.getElementById("bench-rows");
  const noteEl = document.getElementById("bench-note");
  let current = "http";

  function render(key) {
    current = key;
    const s = BENCH_SUITES[key];
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.benchTab === key)));
    stampEl.textContent = s.stamp;
    headlineEl.textContent = s.headline;
    rivalTagEl.textContent = s.rivalTag;
    headWorkload.textContent = s.workloadCol;
    headBlood.textContent = s.bloodCol;
    headRival.textContent = s.rivalCol;
    noteEl.textContent = s.note;

    rowsEl.innerHTML = s.rows
      .map((r) => {
        const pct = Math.max(2, Math.min(100, Math.round(r.frac * 1000) / 10));
        const leadCls = r.rivalLead ? " is-rival-lead" : "";
        return `<div class="bs-bench-row">
          <div class="bs-row-label">${r.label}<span class="bs-row-sub">${r.sub}</span></div>
          <div class="bs-bar-track"><div class="bs-bar-fill${leadCls}" style="width:${pct}%"></div></div>
          <div class="bs-gain${leadCls}">${r.gain}</div>
          <div class="bs-val-blood">${r.blood}</div>
          <div class="bs-val-rival">${r.rival}</div>
        </div>`;
      })
      .join("");
  }

  tabs.forEach((t) => t.addEventListener("click", () => render(t.dataset.benchTab)));
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("input, select, textarea")) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const bench = document.getElementById("bench");
    const rect = bench.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const idx = tabs.findIndex((t) => t.dataset.benchTab === current);
    const next = (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    playSfx("tab");
    render(tabs[next].dataset.benchTab);
  });
  render("http");
})();

// 3. JMX -> Run -> JTL Exhibit
(function initJmx() {
  const tabs = document.querySelectorAll("[data-jmx-tab]");
  const fileEl = document.getElementById("jmx-file");
  const metaEl = document.getElementById("jmx-meta");
  const codeEl = document.getElementById("jmx-code");

  function render(key) {
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.jmxTab === key)));
    const spec = JMX_TABS[key];
    fileEl.textContent = spec.file;
    metaEl.textContent = spec.meta;
    codeEl.innerHTML = spec.html;
  }

  tabs.forEach((t) => t.addEventListener("click", () => render(t.dataset.jmxTab)));
  render("jmx");
})();

// 4. Architecture Concurrency Visualizer
(function initArch() {
  const tabs = document.querySelectorAll("[data-arch-vus]");
  const lanesEl = document.getElementById("arch-lanes");
  const jvmEl = document.getElementById("arch-jvm-dots");
  const oxRps = document.getElementById("arch-ox-rps");
  const oxRss = document.getElementById("arch-ox-rss");
  const oxReuse = document.getElementById("arch-ox-reuse");
  const jmRps = document.getElementById("arch-jm-rps");
  const jmRss = document.getElementById("arch-jm-rss");
  const jmThreads = document.getElementById("arch-jm-threads");

  function render(vus) {
    const p = ARCH_PRESETS[vus];
    tabs.forEach((t) => t.setAttribute("aria-selected", String(Number(t.dataset.archVus) === vus)));
    lanesEl.innerHTML = p.perWorker
      .map(
        (count, i) => `<div class="worker-lane">
          <div class="worker-lane-title">worker ${i} · ${count} VUs</div>
          <div class="worker-dots">${'<span class="worker-dot"></span>'.repeat(count)}</div>
        </div>`
      )
      .join("");
    jvmEl.innerHTML = '<span class="jvm-dot"></span>'.repeat(p.vus);
    oxRps.textContent = p.oxRps;
    oxRss.textContent = p.oxRss;
    oxReuse.textContent = p.oxReuse;
    jmRps.textContent = p.jmRps;
    jmRss.textContent = p.jmRss;
    jmThreads.textContent = p.jmThreads;
  }

  tabs.forEach((t) => t.addEventListener("click", () => render(Number(t.dataset.archVus))));
  render(200);
})();

// 5. Interactive CLI Builder
(function initCliBuilder() {
  const planSel = document.getElementById("cli-plan");
  const workersIn = document.getElementById("cli-workers");
  const jtlChk = document.getElementById("cli-jtl");
  const rpsChk = document.getElementById("cli-rps");
  const outBtn = document.getElementById("cli-output");
  const outLines = document.getElementById("cli-output-lines");

  function buildCmd() {
    const plan = planSel.value;
    const workers = Math.max(1, Math.min(16, Number(workersIn.value) || 4));
    const parts = ["./oximeter", plan];
    if (plan.includes("https") || plan.includes("dynamic")) {
      parts.push("--ca-cert certs/ca.crt");
    }
    if (jtlChk.checked) {
      const base = plan.replace(".jmx", "");
      parts.push(`--jtl ${base}.jtl`);
    }
    if (rpsChk.checked) {
      parts.push("--rps 5000");
    }
    parts.push(`--workers ${workers}`);
    return parts.join(" ");
  }

  function render() {
    const cmd = buildCmd();
    outLines.innerHTML = `<span class="start-line">${cmd}</span>`;
    outBtn.dataset.cmd = cmd;
  }

  [planSel, workersIn, jtlChk, rpsChk].forEach((el) => el.addEventListener("input", render));
  outBtn.addEventListener("click", () => copyText(outBtn.dataset.cmd, outBtn));
  render();
})();

// 6. Projects dropdown menus (top nav + footer)
const QAINSIGHTS_PROJECTS = [
  { name: "Oximeter", host: "oximeter.qainsights.com", url: "https://oximeter.qainsights.com/", current: true },
  { name: "QAInsights", host: "qainsights.com", url: "https://qainsights.com/" },
  { name: "JMeter.AI (Feather Wand)", host: "jmeter.ai", url: "https://jmeter.ai/" },
  { name: "PerfAtlas (JMeter Plugins)", host: "plugins.jmeter.ai", url: "https://plugins.jmeter.ai/" },
  { name: "Performance Testing Tools", host: "perf.jmeter.ai", url: "https://perf.jmeter.ai/" },
  { name: "JMeter.AI Docs", host: "docs.jmeter.ai", url: "https://docs.jmeter.ai/" },
  { name: "p95 Bench", host: "p95.qainsights.com", url: "https://p95.qainsights.com/" },
  { name: "I Am Speed", host: "iamspeed.dev", url: "https://iamspeed.dev/" },
  { name: "Guess the Speed", host: "guessthespeed.com", url: "https://guessthespeed.com/" },
  { name: "Awesome AI Tools", host: "ai.dosa.dev", url: "https://ai.dosa.dev/" },
  { name: "Achu", host: "achu.app", url: "https://achu.app/" },
  { name: "Robo Mascots", host: "robots.dosa.dev", url: "https://robots.dosa.dev/" },
  { name: "Quick Links", host: "dosa.dev/quicklinks", url: "https://dosa.dev/quicklinks" },
  { name: "Prompticon", host: "github.com/QAInsights", url: "https://github.com/QAInsights/prompticon" },
];

(function initProjectsMenus() {
  const html = QAINSIGHTS_PROJECTS.map(
    (p) => `<a href="${p.url}"${p.current ? ' class="is-current"' : ""}><strong>${p.name}</strong><span>${p.host}</span></a>`
  ).join("");
  document.querySelectorAll("[data-projects-list]").forEach((el) => {
    el.innerHTML = html;
  });

  const menus = [...document.querySelectorAll("[data-projects-menu]")];
  menus.forEach((menu) => {
    menu.addEventListener("toggle", () => {
      if (menu.open) {
        playSfx("tick");
        menus.forEach((other) => {
          if (other !== menu) other.open = false;
        });
      }
    });
  });

  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    menus.forEach((menu) => {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") menus.forEach((m) => (m.open = false));
  });
})();

// 7. Tactile UI SFX + top-right speaker icon + clickable Oximeter pulse logo
(function initSound() {
  attachGlobalClicks();

  const soundBtn = document.getElementById("sound-toggle");
  function syncSoundBtn() {
    const m = isMuted();
    soundBtn.setAttribute("aria-pressed", String(m));
    soundBtn.setAttribute("aria-label", m ? "Unmute UI sound effects" : "Mute UI sound effects");
    soundBtn.setAttribute("title", m ? "Sound off (click to unmute)" : "Sound on (click to mute)");
  }
  soundBtn.addEventListener("click", () => {
    toggleMuted();
    syncSoundBtn();
  });
  syncSoundBtn();

  const drop = document.getElementById("oximeter-drop");
  if (drop) {
    drop.addEventListener("click", () => playSfx("pulse"));
  }
})();
