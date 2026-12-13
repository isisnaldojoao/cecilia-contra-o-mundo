import { CHARACTERS, MAPS } from "./content.js";
import { consumeEvents, ensureAudio, isMuted, loadMute, playMusic, setMuted, sfxUi } from "./audio.js";
import { mazeCamera, noteEvents, renderGame, renderHero, renderPreview, resetFx, setReticle } from "./render.js";
import { createGfx } from "./sprites.js";

const gfx = createGfx();
const socket = window.io();

const titleEl = document.getElementById("screen-title");
const lobbyEl = document.getElementById("screen-lobby");
const gameEl = document.getElementById("screen-game");
const canvas = document.getElementById("game");
const overlay = document.getElementById("overlay");
const nameInput = document.getElementById("name");
const codeInput = document.getElementById("code");
const connEl = document.getElementById("conn");
const muteBtn = document.getElementById("btn-mute");
const charPick = document.getElementById("char-pick");
const modePick = document.getElementById("mode-pick");

let screen = "title";
let myId = null;
let selected = "joao";
let mode = "coop";
let lobby = null;
let game = null;
let shownPhase = "";
let overlayKey = "";
let escOpen = false;
let online = false;
const held = new Set();
const aim = { x: 0, z: 0 };
const pointer = { x: 320, y: 166 };
let lastSent = "";

const params = new URLSearchParams(location.search);
const paramCode = (params.get("sala") || "").toUpperCase();
if (paramCode) codeInput.value = paramCode;

try {
  const savedName = localStorage.getItem("ccm-name");
  if (savedName) nameInput.value = savedName;
} catch {
  /* ignore */
}
loadMute();
paintMute();

function show(name) {
  screen = name;
  titleEl.classList.toggle("hidden", name !== "title");
  lobbyEl.classList.toggle("hidden", name !== "lobby");
  gameEl.classList.toggle("hidden", name !== "game");
  if (name === "game") {
    fit();
    canvas.focus();
  }
}

function fit() {
  const scale = Math.min(window.innerWidth / 640, window.innerHeight / 360);
  canvas.style.width = `${Math.max(320, Math.floor(640 * scale))}px`;
  canvas.style.height = `${Math.max(180, Math.floor(360 * scale))}px`;
}

function setEsc(open) {
  escOpen = !!open;
  document.getElementById("esc-menu")?.classList.toggle("hidden", !escOpen);
  if (screen === "game") socket.emit("menu", { open: escOpen });
  held.clear();
  sendInput(true);
  if (!escOpen && screen === "game") canvas.focus();
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.getElementById("toasts").appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function savedSession() {
  try {
    return JSON.parse(sessionStorage.getItem("ccm") || "null");
  } catch {
    return null;
  }
}

function rememberSession(token, code) {
  sessionStorage.setItem("ccm", JSON.stringify({ token, code }));
}

function playerName() {
  const name = nameInput.value.trim().slice(0, 14);
  try {
    if (name) localStorage.setItem("ccm-name", name);
  } catch {
    /* ignore */
  }
  return name;
}

function poseCycle(now, who) {
  const c = Math.floor(now / 180) % 10;
  if (who === "cecilia") {
    if (c === 6) return "cast";
    if (c === 7) return "kick";
    return c % 2 ? "walkA" : "idle";
  }
  if (c === 6) return "punch";
  if (c === 7) return "kick";
  if (c === 8) return "hero";
  return c % 2 ? "walkA" : "idle";
}

function paintMute() {
  muteBtn.textContent = isMuted() ? "som mudo" : "som ligado";
}

function toggleMute() {
  ensureAudio();
  setMuted(!isMuted());
  paintMute();
}

charPick.innerHTML = Object.values(CHARACTERS).map((ch) => `
  <button type="button" class="roster-card ${ch.id === selected ? "on" : ""}" data-char="${ch.id}">
    <canvas data-hero="${ch.id}" width="120" height="108"></canvas>
    <strong>${ch.name}</strong>
    <span>${ch.title}</span>
  </button>`).join("");

charPick.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-char]");
  if (!btn) return;
  selected = btn.dataset.char;
  for (const el of charPick.querySelectorAll("[data-char]")) {
    el.classList.toggle("on", el.dataset.char === selected);
  }
  sfxUi();
});

modePick.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-mode]");
  if (!btn) return;
  mode = btn.dataset.mode === "coop" ? "coop" : "versus";
  for (const el of modePick.querySelectorAll("[data-mode]")) {
    el.classList.toggle("on", el.dataset.mode === mode);
  }
  sfxUi();
});

document.getElementById("btn-create").addEventListener("click", () => {
  try {
    ensureAudio();
    playMusic("title");
  } catch {
    /* o som não pode impedir a sala */
  }
  socket.emit("create", { name: playerName(), charId: selected, mode });
});

document.getElementById("btn-join").addEventListener("click", () => {
  ensureAudio();
  playMusic("title");
  const code = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  if (code.length < 4) {
    toast("O código tem 4 caracteres.");
    return;
  }
  socket.emit("join", { code, name: playerName(), charId: selected });
});

codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
});
codeInput.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") {
    ev.preventDefault();
    document.getElementById("btn-join").click();
  }
});

lobbyEl.addEventListener("click", (ev) => {
  ensureAudio();
  const map = ev.target.closest(".map-card");
  if (map?.dataset.map) {
    sfxUi();
    socket.emit("pickMap", { mapId: map.dataset.map });
    return;
  }
  const pick = ev.target.closest("[data-pick]");
  if (pick) {
    sfxUi();
    socket.emit("pickChar", { charId: pick.dataset.pick });
    return;
  }
  const modeBtn = ev.target.closest("[data-mode]");
  if (modeBtn) {
    sfxUi();
    socket.emit("pickMode", { mode: modeBtn.dataset.mode });
    return;
  }
  if (ev.target.closest("#btn-start")) socket.emit("start");
  if (ev.target.closest("#btn-copy")) copyLink();
  if (ev.target.closest("#btn-leave")) socket.emit("leaveRoom");
});

document.getElementById("ov-again").addEventListener("click", () => {
  ensureAudio();
  socket.emit("retry");
});
document.getElementById("ov-lobby").addEventListener("click", () => {
  ensureAudio();
  socket.emit("leaveMatch");
});
muteBtn.addEventListener("click", toggleMute);

function copyLink() {
  if (!lobby) return;
  const url = `${location.origin}/?sala=${lobby.code}`;
  navigator.clipboard?.writeText(url).then(
    () => toast("Link copiado."),
    () => toast(url)
  );
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function paintLobby() {
  if (!lobby) return;
  const me = lobby.players.find((p) => p.id === myId);
  const host = myId && myId === lobby.hostId;
  const slots = [0, 1].map((i) => {
    const p = lobby.players[i];
    if (!p) {
      const wait = lobby.mode === "coop"
        ? "Entra outra pessoa para jogar junto. Sozinho, as ondas começam mesmo assim."
        : "Esperando o adversário. Sozinho, a outra bola entra no automático.";
      return `<article class="slot empty">${wait}</article>`;
    }
    const mine = p.id === myId;
    const ch = CHARACTERS[p.charId];
    const picks = mine
      ? `<div class="mini-pick">${Object.values(CHARACTERS).map((ch) =>
          `<button type="button" data-pick="${ch.id}" class="${p.charId === ch.id ? "on" : ""}">${esc(ch.name.split(" ")[0])}</button>`
        ).join("")}</div>`
      : "";
    return `<article class="slot">
      <canvas data-slot="1" data-char="${esc(p.charId)}" data-alt="${p.alt ? "1" : ""}" width="96" height="112"></canvas>
      <div>
        <p class="who">${mine ? "Você" : "Dupla"}${p.id === lobby.hostId ? " · abre a sala" : ""}</p>
        <h3>${esc(p.name)}</h3>
        <p class="who">${esc(ch.name)} · ${esc(ch.title)}</p>
        ${picks}
      </div>
    </article>`;
  }).join("");

  const cards = MAPS.map((map) => {
    const on = map.id === lobby.mapId ? "on" : "";
    const clear = lobby.clears?.[map.id];
    const dots = "●".repeat(map.heat) + "○".repeat(4 - map.heat);
    return `<button type="button" class="map-card ${on}" data-map="${map.id}">
      <span class="tag">${esc(map.session)}</span>
      ${clear ? `<span class="stamp">${esc(clear.grade)} ${clear.score}</span>` : ""}
      <canvas data-map="${map.id}" width="320" height="150"></canvas>
      <div class="body">
        <strong>${esc(map.name)}</strong>
        <em>${esc(map.blurb)}</em>
        <span class="heat" aria-label="intensidade ${map.heat} de 4">${dots}</span>
      </div>
    </button>`;
  }).join("");

  const together = lobby.mode === "coop";
  const modeButtons = host
    ? `<div class="modes lobby-modes">
        <button type="button" class="mode-card ${together ? "on" : ""}" data-mode="coop"><strong>Juntos</strong><span>Contra as ondas</span></button>
        <button type="button" class="mode-card ${together ? "" : "on"}" data-mode="versus"><strong>Contra</strong><span>Uma bola contra a outra</span></button>
      </div>`
    : "";
  lobbyEl.innerHTML = `<div class="lobby-wrap">
    <div class="lobby-top">
      <div>
        <p class="eyebrow light">${together ? "Juntos" : "Contra"}</p>
        <h2>Saguão</h2>
        <p>${host
          ? (together ? "Escolhe o palco. Vocês enfrentam as ondas." : "Escolhe o palco. Uma bola contra a outra.")
          : "Quem abriu a sala escolhe o modo, o palco e começa."}</p>
        ${modeButtons}
      </div>
      <div class="ticket">
        <div>Código da sala</div>
        <strong>${esc(lobby.code)}</strong>
        <button type="button" class="btn" id="btn-copy">Copiar link</button>
      </div>
    </div>
    <div class="lobby-grid">
      <div class="slots">${slots}</div>
      <div>
        <div class="maps">${cards}</div>
      </div>
    </div>
    <div class="lobby-actions">
      ${host ? `<button type="button" class="btn" id="btn-start">${together ? "Começar ondas" : "Começar luta"}</button>` : `<p class="hint">Aguardando quem abriu a sala…</p>`}
      <button type="button" class="btn ghost" id="btn-leave">Sair</button>
    </div>
  </div>`;
}

function clock(total) {
  const s = Math.max(0, Math.floor(total || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function updateOverlay(state) {
  const end = state.phase === "clear" || state.phase === "fail";
  const pause = !!state.paused && !end;
  const show = end || pause;
  const key = `${show}|${pause}|${state.phase}|${state.score}|${state.stats?.grade || ""}`;
  if (key === overlayKey) return;
  overlayKey = key;
  overlay.classList.toggle("hidden", !show);
  if (!show) return;
  held.clear();
  sendInput(true);
  const grade = document.getElementById("ov-grade");
  const title = document.getElementById("ov-title");
  const sub = document.getElementById("ov-sub");
  const stats = document.getElementById("ov-stats");
  const again = document.getElementById("ov-again");
  const map = MAPS.find((m) => m.id === state.mapId);
  if (pause) {
    grade.textContent = "";
    grade.className = "grade";
    title.textContent = "Pausado";
    sub.textContent = "A outra pessoa desconectou. A luta espera ela voltar.";
    stats.innerHTML = "";
    again.classList.add("hidden");
    return;
  }
  again.classList.remove("hidden");
  const g = state.stats?.grade || (state.phase === "clear" ? "B" : "C");
  grade.textContent = g;
  grade.className = `grade ${g}`;
  const winner = (state.players || []).find((p) => p.id === state.winnerId);
  title.textContent = state.phase === "clear"
    ? (state.versus ? (winner ? `${winner.name} venceu` : "Fim da luta") : "Ondas limpas")
    : (state.versus ? "Os dois caíram" : "As bolas caíram");
  sub.textContent = map ? map.name : "";
  const st = state.stats || {};
  const rows = [
    ["Tempo", clock(st.time)],
    ["Pontos", String(state.score || 0)],
    ["Maior combo", String(st.maxCombo || 0)],
    ["Juntos", String(st.syncs || 0)],
    ["Ataques totais", String(st.allouts || 0)],
    ["Quedas", String(st.downs || 0)],
  ];
  stats.innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><span>${v}</span></li>`).join("");
}

function readInput() {
  const down = (code) => !escOpen && held.has(code);
  return {
    left: down("KeyA") || down("ArrowLeft"),
    right: down("KeyD") || down("ArrowRight"),
    up: down("KeyW") || down("ArrowUp"),
    down: down("KeyS") || down("ArrowDown"),
    jump: down("Space"),
    attack: down("KeyJ") || down("KeyZ"),
    guard: down("KeyK") || down("KeyX"),
    persona: down("KeyL") || down("KeyC"),
    dash: down("ShiftLeft") || down("ShiftRight"),
    burst: down("KeyE"),
    pulse: down("KeyR"),
    allout: down("KeyF"),
    aimX: aim.x,
    aimY: aim.z,
  };
}

function syncAim() {
  const cam = mazeCamera();
  aim.x = pointer.x - 640 / 2 + cam.x;
  aim.z = pointer.y - (360 - 28) / 2 + cam.z;
  setReticle(pointer.x, pointer.y, screen === "game" && !escOpen);
}

canvas.addEventListener("mousemove", (ev) => {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 640;
  pointer.y = ((ev.clientY - rect.top) / rect.height) * 360;
  syncAim();
  sendInput(false);
});

function sendInput(force) {
  if (screen !== "game" || !online) return;
  const input = readInput();
  const key = JSON.stringify(input);
  if (!force && key === lastSent) return;
  lastSent = key;
  socket.emit("input", input);
}

document.getElementById("esc-back").addEventListener("click", () => setEsc(false));
document.getElementById("esc-leave").addEventListener("click", () => {
  setEsc(false);
  socket.emit("leaveMatch");
});

window.addEventListener("keydown", (ev) => {
  if (ev.code === "Escape") {
    if (screen !== "game") return;
    ev.preventDefault();
    const ended = game && (game.phase === "clear" || game.phase === "fail");
    if (ended) {
      socket.emit("leaveMatch");
      return;
    }
    setEsc(!escOpen);
    return;
  }
  if (escOpen) return;
  if (ev.code === "KeyM" && !ev.repeat) {
    toggleMute();
    return;
  }
  if (screen !== "game") return;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  held.add(ev.code);
  sendInput(false);
});
window.addEventListener("keyup", (ev) => {
  held.delete(ev.code);
  sendInput(false);
});
window.addEventListener("blur", () => {
  held.clear();
  sendInput(true);
});
window.addEventListener("resize", fit);
setInterval(() => sendInput(true), 200);

socket.on("connect", () => {
  online = true;
  connEl.textContent = "";
  const saved = savedSession();
  if (paramCode && saved && saved.code !== paramCode) {
    sessionStorage.removeItem("ccm");
    return;
  }
  if (saved?.token) socket.emit("hello", { token: saved.token, code: saved.code });
});

socket.on("disconnect", () => {
  online = false;
  connEl.textContent = "Reconectando…";
});

socket.on("welcome", (w) => {
  myId = w.playerId;
  rememberSession(w.token, w.code);
});

socket.on("helloFail", () => {
  sessionStorage.removeItem("ccm");
  toast("A sala anterior fechou.");
  if (screen !== "title") show("title");
});

socket.on("lobby", (data) => {
  lobby = data;
  game = null;
  escOpen = false;
  document.getElementById("esc-menu")?.classList.add("hidden");
  overlayKey = "";
  overlay.classList.add("hidden");
  show("lobby");
  playMusic("title");
  paintLobby();
});

socket.on("begin", ({ mapId }) => {
  resetFx();
  escOpen = false;
  document.getElementById("esc-menu")?.classList.add("hidden");
  overlayKey = "";
  shownPhase = "intro";
  const map = MAPS.find((m) => m.id === mapId);
  show("game");
  playMusic(map?.music || "metro");
  sendInput(true);
});

socket.on("state", (state) => {
  noteEvents(state);
  consumeEvents(state);
  if (state.phase !== shownPhase) {
    if (state.phase === "clear") playMusic("win");
    if (state.phase === "fail") playMusic("fail");
    shownPhase = state.phase;
  }
  game = state;
});

socket.on("toast", ({ msg }) => toast(msg));
socket.on("bye", () => {
  sessionStorage.removeItem("ccm");
  escOpen = false;
  document.getElementById("esc-menu")?.classList.add("hidden");
  myId = null;
  lobby = null;
  game = null;
  show("title");
  playMusic("title");
});

fetch("/api/info")
  .then((r) => r.json())
  .then((info) => {
    const lines = [`Neste computador: http://localhost:${info.port}`];
    for (const host of info.hosts || []) lines.push(`Na mesma rede: http://${host}:${info.port}`);
    document.getElementById("net-info").textContent = lines.join("\n");
  })
  .catch(() => {});

function loop(now) {
  requestAnimationFrame(loop);
  if (screen === "title") {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cards = [...charPick.querySelectorAll("canvas[data-hero]")];
    cards.forEach((c, i) => {
      const t = ((now / 900) + i * 0.22) % 1;
      const jumping = !calm && t < 0.42;
      const lift = jumping ? Math.sin((t / 0.42) * Math.PI) * 22 : 0;
      c.style.transform = `translateY(${-lift}px)`;
      renderHero(c.getContext("2d"), gfx, c.dataset.hero, jumping ? "jump" : "idle", 1);
    });
  } else if (screen === "lobby") {
    for (const c of lobbyEl.querySelectorAll("canvas[data-map]")) {
      renderPreview(c.getContext("2d"), c.dataset.map, now, gfx);
    }
    for (const c of lobbyEl.querySelectorAll("canvas[data-slot]")) {
      const id = c.dataset.alt === "1" ? `${c.dataset.char}Alt` : c.dataset.char;
      renderHero(c.getContext("2d"), gfx, id, "idle", 1);
    }
  } else if (screen === "game" && game) {
    renderGame(canvas.getContext("2d"), game, gfx, myId, now);
    syncAim();
    updateOverlay(game);
  }
}

document.fonts?.ready?.then(() => playMusic("title")).catch(() => playMusic("title"));
requestAnimationFrame(loop);
