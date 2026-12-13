import crypto from "crypto";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { CHARACTERS, MAPS } from "../public/js/content.js";
import { createMatch, emptyInput, setInput, snapshot, step } from "./sim.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TICK = 1000 / 30;

const rooms = new Map();
const byToken = new Map();
const bySocket = new Map();

function lanHosts() {
  const hosts = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      const v4 = net.family === "IPv4" || net.family === 4;
      if (v4 && !net.internal) hosts.push(net.address);
    }
  }
  return hosts;
}

function cleanName(s) {
  const t = String(s ?? "")
    .replace(/[^\p{L}\p{N} ._-]/gu, "")
    .trim()
    .slice(0, 14);
  return t || "Jogador";
}

function cleanChar(c) {
  return Object.prototype.hasOwnProperty.call(CHARACTERS, c) ? c : "joao";
}

function cleanMode(mode) {
  return mode === "coop" ? "coop" : "versus";
}

function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i += 1) code += alphabet[crypto.randomInt(alphabet.length)];
  if (rooms.has(code)) return makeCode();
  return code;
}

function locate(socketId) {
  const hit = bySocket.get(socketId);
  if (!hit) return null;
  const room = rooms.get(hit.code);
  if (!room) return null;
  const player = room.players.find((p) => p.id === hit.id);
  if (!player) return null;
  return { room, player };
}

function bind(socket, room, player) {
  if (player.socketId && player.socketId !== socket.id) bySocket.delete(player.socketId);
  player.socketId = socket.id;
  player.connected = true;
  bySocket.set(socket.id, { code: room.code, id: player.id });
  socket.join(room.code);
}

function withAlt(players) {
  const seen = {};
  return players
    .filter((p) => p.connected)
    .map((p) => {
      seen[p.charId] = (seen[p.charId] || 0) + 1;
      return {
        id: p.id,
        name: p.name,
        charId: p.charId,
        alt: seen[p.charId] > 1,
      };
    });
}

function lobbyOf(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    mapId: room.mapId,
    mode: room.mode || "versus",
    status: room.status,
    players: withAlt(room.players),
    clears: room.clears,
  };
}

function sendLobby(room) {
  const io = room.io;
  for (const p of room.players) {
    if (!p.connected || !p.socketId) continue;
    io.to(p.socketId).emit("lobby", lobbyOf(room));
  }
}

function gradeRank(g) {
  return { S: 4, A: 3, B: 2, C: 1 }[g] || 0;
}

function refreshPause(room) {
  if (room.status !== "playing" || !room.match) return;
  const humans = room.match.players.filter((p) => !p.cpu);
  const online = room.players.filter((p) => p.connected && humans.some((h) => h.id === p.id)).length;
  room.match.paused = !!room.menuPause || (humans.length > 0 && online < humans.length);
}

function startMatch(room) {
  const roster = room.players
    .filter((p) => p.connected)
    .map((p) => ({ id: p.id, name: p.name, charId: p.charId }));
  if (!roster.length) return;
  room.match = createMatch(room.mapId, roster, room.mode);
  room.menuPause = false;
  room.status = "playing";
  room.savedClear = false;
  for (const p of roster) setInput(room.match, p.id, emptyInput());
  const cpu = room.match.players.find((p) => p.cpu);
  if (room.mode === "coop" && roster.length < 2) {
    room.io.to(room.code).emit("toast", { msg: `${cpu?.name || "Cecilia"} está do outro lado. Encontrem-se e lutem juntos.` });
  } else if (cpu) {
    room.io.to(room.code).emit("toast", { msg: `Sem a outra pessoa, ${cpu.name} entra no automático.` });
  }
  room.io.to(room.code).emit("begin", { mapId: room.mapId });
  room.io.to(room.code).emit("state", snapshot(room.match));
}

function leaveSocket(socket, intentional) {
  const hit = locate(socket.id);
  if (!hit) return;
  const { room, player } = hit;
  player.connected = false;
  player.socketId = null;
  bySocket.delete(socket.id);
  socket.leave(room.code);
  if (intentional) {
    room.players = room.players.filter((p) => p.id !== player.id);
    byToken.delete(player.token);
    if (room.hostId === player.id) {
      const next = room.players.find((p) => p.connected);
      room.hostId = next ? next.id : "";
    }
  }
  if (!room.players.some((p) => p.connected)) {
    room.emptySince = Date.now();
  } else if (room.status === "lobby") {
    sendLobby(room);
    if (intentional) {
      room.io.to(room.code).emit("toast", { msg: `${player.name} saiu da sala.` });
    }
  }
}

const app = express();
const http = createServer(app);
const io = new Server(http);

app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.static(path.join(__dirname, "../public")));
app.get("/api/info", (_req, res) => {
  res.json({ port: PORT, hosts: lanHosts() });
});

io.on("connection", (socket) => {
  socket.on("hello", ({ token, code } = {}) => {
    const saved = token ? byToken.get(token) : null;
    if (!saved) {
      socket.emit("helloFail", { code: code || "" });
      return;
    }
    const room = rooms.get(saved.code);
    const player = room?.players.find((p) => p.id === saved.playerId);
    if (!room || !player) {
      byToken.delete(token);
      socket.emit("helloFail", { code: saved.code });
      return;
    }
    bind(socket, room, player);
    room.emptySince = 0;
    socket.emit("welcome", { playerId: player.id, token: player.token, code: room.code });
    if (room.status === "playing" && room.match) {
      socket.emit("begin", { mapId: room.mapId });
      socket.emit("state", snapshot(room.match));
    } else {
      sendLobby(room);
    }
    socket.to(room.code).emit("toast", { msg: `${player.name} voltou.` });
  });

  socket.on("create", ({ name, charId, mode } = {}, ack) => {
    leaveSocket(socket, true);
    const code = makeCode();
    const token = crypto.randomBytes(16).toString("hex");
    const player = {
      id: crypto.randomBytes(4).toString("hex"),
      token,
      name: cleanName(name),
      charId: cleanChar(charId),
      socketId: null,
      connected: false,
    };
    const room = {
      code,
      hostId: player.id,
      mapId: "metro",
      mode: cleanMode(mode),
      status: "lobby",
      players: [player],
      match: null,
      clears: {},
      savedClear: false,
      emptySince: 0,
      io,
    };
    rooms.set(code, room);
    byToken.set(token, { code, playerId: player.id });
    bind(socket, room, player);
    socket.emit("welcome", { playerId: player.id, token, code });
    sendLobby(room);
    console.log(`sala ${code} criada por ${player.name}`);
    if (typeof ack === "function") ack({ ok: true, code });
  });

  socket.on("join", ({ code, name, charId } = {}, ack) => {
    const room = rooms.get(String(code || "").toUpperCase().trim());
    if (!room) {
      socket.emit("toast", { msg: "Não achei essa sala." });
      if (typeof ack === "function") ack({ ok: false });
      return;
    }
    if (room.status !== "lobby") {
      socket.emit("toast", { msg: "Essa sessão já começou. Espera a próxima." });
      if (typeof ack === "function") ack({ ok: false });
      return;
    }
    const connected = room.players.filter((p) => p.connected);
    if (connected.length >= 2) {
      socket.emit("toast", { msg: "A sala já tem duas pessoas." });
      if (typeof ack === "function") ack({ ok: false });
      return;
    }
    leaveSocket(socket, true);
    const assigned = cleanChar(charId);
    const token = crypto.randomBytes(16).toString("hex");
    const player = {
      id: crypto.randomBytes(4).toString("hex"),
      token,
      name: cleanName(name),
      charId: assigned,
      socketId: null,
      connected: false,
    };
    room.players.push(player);
    byToken.set(token, { code: room.code, playerId: player.id });
    bind(socket, room, player);
    room.emptySince = 0;
    socket.emit("welcome", { playerId: player.id, token, code: room.code });
    sendLobby(room);
    socket.to(room.code).emit("toast", { msg: `${player.name} entrou na sala.` });
    console.log(`${player.name} entrou na sala ${room.code}`);
    if (typeof ack === "function") ack({ ok: true, code: room.code });
  });

  socket.on("pickChar", ({ charId } = {}) => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "lobby") return;
    hit.player.charId = cleanChar(charId);
    sendLobby(hit.room);
  });

  socket.on("pickMode", ({ mode } = {}) => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "lobby") return;
    if (hit.player.id !== hit.room.hostId) {
      socket.emit("toast", { msg: "Quem abriu a sala escolhe o modo." });
      return;
    }
    hit.room.mode = cleanMode(mode);
    sendLobby(hit.room);
  });

  socket.on("pickMap", ({ mapId } = {}) => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "lobby") return;
    if (hit.player.id !== hit.room.hostId) {
      socket.emit("toast", { msg: "Quem abriu a sala escolhe o mapa." });
      return;
    }
    if (!MAPS.some((m) => m.id === mapId)) return;
    hit.room.mapId = mapId;
    sendLobby(hit.room);
  });

  socket.on("start", () => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "lobby") return;
    if (hit.player.id !== hit.room.hostId) {
      socket.emit("toast", { msg: "Quem abriu a sala começa a sessão." });
      return;
    }
    if (!hit.room.players.some((p) => p.connected)) return;
    startMatch(hit.room);
  });

  socket.on("retry", () => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "playing") return;
    startMatch(hit.room);
  });

  socket.on("menu", ({ open } = {}) => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "playing") return;
    hit.room.menuPause = !!open;
  });

  socket.on("leaveMatch", () => {
    const hit = locate(socket.id);
    if (!hit) return;
    hit.room.menuPause = false;
    if (hit.room.status === "playing") {
      hit.room.status = "lobby";
      hit.room.match = null;
      sendLobby(hit.room);
      return;
    }
    leaveSocket(socket, true);
    socket.emit("bye");
  });

  socket.on("leaveRoom", () => {
    leaveSocket(socket, true);
    socket.emit("bye");
  });

  socket.on("input", (raw) => {
    const hit = locate(socket.id);
    if (!hit || hit.room.status !== "playing" || !hit.room.match) return;
    setInput(hit.room.match, hit.player.id, raw);
  });

  socket.on("disconnect", () => {
    const hit = locate(socket.id);
    if (!hit) return;
    hit.player.connected = false;
    hit.player.socketId = null;
    bySocket.delete(socket.id);
    if (!hit.room.players.some((p) => p.connected)) hit.room.emptySince = Date.now();
    else if (hit.room.status === "lobby") sendLobby(hit.room);
  });
});

setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.players.some((p) => p.connected)) {
      if (!room.emptySince) room.emptySince = Date.now();
      if (Date.now() - room.emptySince > 8000) {
        for (const p of room.players) byToken.delete(p.token);
        rooms.delete(room.code);
        console.log(`sala ${room.code} fechou`);
      }
      continue;
    }
    room.emptySince = 0;
    if (room.status !== "playing" || !room.match) continue;
    refreshPause(room);
    try {
      if (!room.match.paused) step(room.match);
      else room.match.events = [];
    } catch (err) {
      console.error(`tick ${room.code}`, err);
      continue;
    }
    if (room.match.phase === "clear" && room.match.graded && !room.savedClear) {
      room.savedClear = true;
      const grade = room.match.stats.grade;
      const score = room.match.score;
      const prev = room.clears[room.mapId];
      if (!prev || score > prev.score || gradeRank(grade) > gradeRank(prev.grade)) {
        room.clears[room.mapId] = { grade, score };
      }
    }
    io.to(room.code).emit("state", snapshot(room.match));
  }
}, TICK);

http.listen(PORT, "0.0.0.0", () => {
  const hosts = lanHosts();
  console.log("");
  console.log("  Cecilia Contra o Mundo");
  console.log(`  neste PC     http://localhost:${PORT}`);
  for (const host of hosts) console.log(`  na rede      http://${host}:${PORT}`);
  console.log("");
});
