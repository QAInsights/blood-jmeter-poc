// Procedural dark-analog UI micro-foley inspired by blood-lang.org (Click.ts + bloodSfx.ts)
const MUTE_KEY = "oximeter:sfx-muted";
const SYNTH_PITCHES = [0.8909, 1.0, 1.1225, 1.1892, 1.3348, 1.4983, 1.0, 1.1892];

let ctx = null;
let noiseBuf = null;
let muted = false;
let heat = 0;
let lastClick = -1e9;
let rr = 0;

try {
  muted = window.localStorage.getItem(MUTE_KEY) === "1";
} catch {}

function ensureAudio() {
  if (muted) return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function getNoiseBuffer(ac) {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  const len = Math.floor(ac.sampleRate * 0.6);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

function makeSwell(ac, peak, attack, length, offset = 0) {
  const t = ac.currentTime + offset;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.005, length));
  g.connect(ac.destination);
  return g;
}

function playTone(ac, fromHz, toHz, out, length, type = "triangle", offset = 0) {
  const t = ac.currentTime + offset;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(fromHz, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), t + length);
  osc.connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function playAir(ac, fromHz, toHz, q, out, length, offset = 0) {
  const t = ac.currentTime + offset;
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const flt = ac.createBiquadFilter();
  flt.type = "bandpass";
  flt.Q.value = q;
  flt.frequency.setValueAtTime(fromHz, t);
  flt.frequency.exponentialRampToValueAtTime(Math.max(60, toHz), t + length);
  src.connect(flt);
  flt.connect(out);
  src.start(t, Math.random() * 0.25, length + 0.02);
}

export function isMuted() {
  return muted;
}

export function toggleMuted() {
  muted = !muted;
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {}
  if (!muted) playSfx("tick");
  return muted;
}

export function playSfx(kind = "tick") {
  const ac = ensureAudio();
  if (!ac) return;

  const now = performance.now();
  const dt = now - lastClick;
  heat = Math.min(1, heat * Math.exp(-Math.max(0, dt) / 900) + 0.12);
  lastClick = now;
  const loud = Math.max(0.15, 1 - 0.85 * Math.max(0, heat - 0.25));

  if (kind === "tick") {
    const hz = 1500 + Math.random() * 180;
    playAir(ac, 3400, 2300, 1.1, makeSwell(ac, 0.16 * loud, 0.0008, 0.014), 0.014);
    playTone(ac, hz, hz * 0.5, makeSwell(ac, 0.07 * loud, 0.001, 0.022), 0.022);
    playTone(ac, 210, 120, makeSwell(ac, 0.07 * loud, 0.002, 0.04), 0.04);
    return;
  }

  if (kind === "tab") {
    const p = SYNTH_PITCHES[rr++ % SYNTH_PITCHES.length];
    playAir(ac, 2800, 1600, 1.4, makeSwell(ac, 0.11 * loud, 0.001, 0.02), 0.02);
    playTone(ac, 146.83 * p, 110 * p, makeSwell(ac, 0.14 * loud, 0.002, 0.075), 0.075, "sawtooth");
    playTone(ac, 440 * p, 329.63 * p, makeSwell(ac, 0.055 * loud, 0.001, 0.055), 0.055, "triangle");
    return;
  }

  if (kind === "copy") {
    // Hand-stamped crimson rubber stamp thud + crisp metallic confirmation
    playAir(ac, 1900, 620, 0.9, makeSwell(ac, 0.22, 0.001, 0.038), 0.038);
    playTone(ac, 165, 58, makeSwell(ac, 0.24, 0.002, 0.11), 0.11, "triangle");
    playTone(ac, 587.33, 880, makeSwell(ac, 0.07, 0.002, 0.095, 0.028), 0.095, "sine", 0.028);
    return;
  }

  if (kind === "pulse") {
    // Oximeter drop Easter egg: subtle heartbeat lub-dub + SpO2 monitor ping
    playTone(ac, 96, 48, makeSwell(ac, 0.22, 0.004, 0.11), 0.11, "sine");
    playTone(ac, 118, 56, makeSwell(ac, 0.16, 0.004, 0.09, 0.13), 0.09, "sine", 0.13);
    playTone(ac, 880, 880, makeSwell(ac, 0.065, 0.002, 0.085, 0.02), 0.085, "sine", 0.02);
    return;
  }

  if (kind === "whoosh") {
    playAir(ac, 280, 1450, 1.3, makeSwell(ac, 0.07, 0.07, 0.28), 0.28);
    playTone(ac, 92, 174, makeSwell(ac, 0.06, 0.06, 0.26), 0.26, "triangle");
  }
}

export function attachGlobalClicks() {
  document.addEventListener("click", (e) => {
    const el = e.target instanceof Element ? e.target.closest("button, a, select, input[type='checkbox']") : null;
    if (!el) return;
    if (el.hasAttribute("data-sfx-custom")) return;
    if (el.matches("a.bs-stamp")) {
      playSfx("whoosh");
    } else if (el.matches("[role='tab']")) {
      playSfx("tab");
    } else {
      playSfx("tick");
    }
  });
}
