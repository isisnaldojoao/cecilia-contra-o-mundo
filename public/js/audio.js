const MUSIC_ON = false;

let ac = null;
let master = null;
let musicTimer = 0;
let musicToken = 0;
let current = "";
let muted = false;
let heard = -1;

const MIDI = (n) => 440 * 2 ** ((n - 69) / 12);

const LOOPS = {
  title: { bpm: 132, bass: [48, 48, 55, 48, 53, 53, 50, 48], lead: [72, 74, 76, 79, 76, 74, 72, 67] },
  metro: { bpm: 148, bass: [45, 45, 52, 48, 45, 43, 48, 45], lead: [69, 72, 76, 74, 72, 69, 67, 64] },
  snow: { bpm: 112, bass: [40, 47, 42, 40, 45, 42, 38, 40], lead: [64, 67, 71, 74, 71, 67, 64, 62] },
  alley: { bpm: 126, bass: [41, 41, 48, 46, 41, 39, 46, 44], lead: [65, 68, 73, 70, 68, 65, 63, 61] },
  tower: { bpm: 96, bass: [36, 36, 43, 36, 34, 36, 41, 36], lead: [72, 75, 70, 68, 75, 72, 63, 68] },
  win: { bpm: 138, bass: [48, 55, 60, 52], lead: [72, 76, 79, 84] },
  fail: { bpm: 80, bass: [48, 46, 43, 40], lead: [67, 64, 60, 55] },
};

export function ensureAudio() {
  if (!ac) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ac = new Ctx();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.14;
    master.connect(ac.destination);
  }
  if (ac.state === "suspended") ac.resume();
  return ac;
}

export function isMuted() {
  return muted;
}

export function setMuted(next) {
  muted = !!next;
  if (master) master.gain.value = muted ? 0 : 0.14;
  try {
    localStorage.setItem("ccm-mute", muted ? "1" : "0");
  } catch {
    /* ignore */
  }
  return muted;
}

export function loadMute() {
  try {
    if (localStorage.getItem("ccm-mute") === "1") setMuted(true);
  } catch {
    /* ignore */
  }
}

function tone(freq, when, dur, type, gain) {
  if (!ac || muted) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(gain, when);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g);
  g.connect(master);
  o.start(when);
  o.stop(when + dur + 0.02);
}

function noise(when, dur, gain, freq) {
  if (!ac || muted) return;
  const n = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(when);
}

export function playMusic(id) {
  if (!MUSIC_ON) {
    stopMusic();
    return;
  }
  ensureAudio();
  if (!LOOPS[id] || current === id) return;
  current = id;
  musicToken += 1;
  const token = musicToken;
  const loop = LOOPS[id];
  const beat = 60 / loop.bpm;
  const step = beat / 1;
  if (musicTimer) window.clearInterval(musicTimer);

  const schedule = () => {
    if (!ac || token !== musicToken) return;
    const start = ac.currentTime + 0.05;
    loop.bass.forEach((n, i) => {
      tone(MIDI(n), start + i * step, step * 0.9, "triangle", 0.08);
    });
    loop.lead.forEach((n, i) => {
      tone(MIDI(n), start + i * step, step * 0.55, "square", 0.045);
    });
  };
  schedule();
  musicTimer = window.setInterval(schedule, loop.bass.length * step * 1000 - 40);
}

export function stopMusic() {
  current = "";
  musicToken += 1;
  if (musicTimer) window.clearInterval(musicTimer);
  musicTimer = 0;
}

export function sfxHit(heavy) {
  ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  noise(t, heavy ? 0.09 : 0.05, heavy ? 0.2 : 0.12, heavy ? 1400 : 900);
  tone(heavy ? 180 : 240, t, 0.08, "square", 0.06);
}

export function sfxPersona() {
  ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(520, t, 0.18, "sawtooth", 0.05);
  tone(780, t + 0.05, 0.22, "square", 0.04);
  tone(1040, t + 0.1, 0.28, "triangle", 0.05);
}

export function sfxPickup() {
  ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(660, t, 0.08, "square", 0.05);
  tone(880, t + 0.07, 0.1, "square", 0.05);
}

export function sfxUi() {
  ensureAudio();
  if (!ac) return;
  tone(740, ac.currentTime, 0.06, "square", 0.04);
}

export function sfxDown() {
  ensureAudio();
  if (!ac) return;
  const t = ac.currentTime;
  tone(200, t, 0.2, "sawtooth", 0.06);
  tone(110, t + 0.08, 0.28, "triangle", 0.07);
}

export function consumeEvents(state) {
  if (!state || state.tick === heard) return;
  heard = state.tick;
  for (const e of state.events || []) {
    if (e.kind === "hit") sfxHit(!!e.launch);
    else if (e.kind === "phit") sfxHit(false);
    else if (e.kind === "persona" || e.kind === "allout") sfxPersona();
    else if (e.kind === "pickup") sfxPickup();
    else if (e.kind === "sync") sfxUi();
    else if (e.kind === "down" || e.kind === "ko") sfxDown();
    else if (e.kind === "wave") sfxUi();
  }
}
