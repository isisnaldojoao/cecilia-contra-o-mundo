import { TILE, VIEW_W, Z_MIN, Z_MAX, getCharacter, getMap } from "../public/js/content.js";

const KIND = {
  capanga: {
    hp: 46,
    speed: 1.15,
    dmg: 8,
    range: 30,
    cd: 52,
    wind: 12,
    strike: 8,
    recover: 14,
    score: 120,
    name: "Capanga",
  },
  sombra: {
    hp: 62,
    speed: 1.45,
    dmg: 11,
    range: 36,
    cd: 46,
    wind: 10,
    strike: 7,
    recover: 16,
    score: 180,
    name: "Sombra",
  },
  boss: {
    hp: 280,
    speed: 0.95,
    dmg: 14,
    range: 42,
    cd: 64,
    wind: 18,
    strike: 10,
    recover: 18,
    score: 1000,
    name: "Chefe",
  },
};

const DMG = {
  joao: [12, 15, 22],
  cecilia: [9, 12, 16],
  luma: [10, 13, 18],
};

export function emptyInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    guard: false,
    persona: false,
    dash: false,
    burst: false,
    pulse: false,
    allout: false,
    aimX: 0,
    aimY: 0,
  };
}

function r1(n) {
  return Math.round(n * 10) / 10;
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function versusRoster(roster) {
  const people = (roster || []).slice(0, 2).map((r) => ({
    id: r.id,
    name: r.name,
    charId: getCharacter(r.charId).id,
    cpu: false,
  }));
  if (!people.length) {
    return [
      { id: "cpu-joao", name: "João", charId: "joao", cpu: true },
      { id: "cpu-cecilia", name: "Cecilia", charId: "cecilia", cpu: true },
    ];
  }
  if (people.length === 1) {
    const other = people[0].charId === "cecilia" ? "joao" : "cecilia";
    const foe = getCharacter(other);
    return [
      people[0],
      { id: `cpu-${other}`, name: foe.name, charId: foe.id, cpu: true },
    ];
  }
  return people;
}

function coopRoster(roster) {
  const people = (roster || []).slice(0, 2).map((r) => ({
    id: r.id,
    name: r.name,
    charId: getCharacter(r.charId).id,
    cpu: false,
  }));
  if (!people.length) {
    return [{ id: "cpu-cecilia", name: "Cecilia", charId: "cecilia", cpu: true }];
  }
  if (people.length === 1) {
    const other = people[0].charId === "cecilia" ? "joao" : "cecilia";
    const pal = getCharacter(other);
    return [
      people[0],
      { id: `cpu-${other}`, name: pal.name, charId: pal.id, cpu: true },
    ];
  }
  return people;
}

export function createMatch(mapId, roster, mode) {
  const map = getMap(mapId);
  const versus = mode !== "coop";
  const players = (versus ? versusRoster(roster) : coopRoster(roster)).map((r, i) => {
    const ch = getCharacter(r.charId);
    const right = versus && i === 1;
    return {
      id: r.id,
      name: r.name || ch.name,
      charId: ch.id,
      alt: false,
      cpu: !!r.cpu,
      x: versus ? (right ? 860 : 240) : 220 + i * 96,
      z: versus ? 58 : 42 + i * 28,
      y: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: right ? -1 : 1,
      hp: ch.maxHp,
      maxHp: ch.maxHp,
      sp: Math.round(ch.maxSp * 0.7),
      maxSp: ch.maxSp,
      state: "idle",
      anim: "idle",
      animT: 0,
      ko: false,
      invuln: 0,
      flash: 0,
      hurtT: 0,
      combo: 0,
      comboT: 0,
      comboStep: 0,
      buffer: "",
      bufferT: 0,
      wantJump: 0,
      guarding: false,
      dashCd: 0,
      personaCd: 0,
      burstT: 0,
      castKind: "",
      airSwung: false,
      shotCd: 0,
      aimX: 0,
      aimZ: 0,
      prev: emptyInput(),
      swingHits: new Set(),
      skill: ch.skill,
    };
  });

  const maze = map.maze || [];
  const start = mazeSpot(maze, "S");
  const rival = mazeSpot(maze, "B");
  players.forEach((p, i) => {
    const at = i === 0 ? start : rival;
    p.x = at.x;
    p.z = at.z;
    p.aimX = at.x + 48;
    p.aimZ = at.z;
  });

  return {
    map,
    mapId: map.id,
    tick: 0,
    cam: 80,
    shake: 0,
    hitstop: 0,
    phase: "intro",
    phaseT: 0,
    wave: 0,
    gauge: 0,
    score: 0,
    versus,
    winnerId: "",
    players,
    enemies: [],
    projectiles: [],
    pickups: [],
    events: [],
    inputBuf: new Map(),
    nextId: 1,
    downT: 0,
    paused: false,
    graded: false,
    stats: { time: 0, maxCombo: 0, syncs: 0, downs: 0, allouts: 0, grade: "" },
    labyrinth: true,
    maze,
    camX: start.x,
    camZ: start.z,
  };
}

export function setInput(m, id, raw) {
  const base = emptyInput();
  if (raw && typeof raw === "object") {
    for (const k of Object.keys(base)) {
      if (k === "aimX" || k === "aimY") base[k] = Number(raw[k]) || 0;
      else base[k] = !!raw[k];
    }
  }
  m.inputBuf.set(id, base);
}

function nid(m) {
  m.nextId += 1;
  return m.nextId;
}

export function spawnEnemy(m, kind, x, z, skin = 0) {
  const spec = KIND[kind] || KIND.capanga;
  const boss = kind === "boss" ? m.map.boss : null;
  const e = {
    id: "e" + nid(m),
    kind,
    variant: boss?.variant || "",
    skin,
    name: boss?.name || spec.name,
    x,
    z,
    y: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: -1,
    hp: boss?.hp || spec.hp,
    maxHp: boss?.hp || spec.hp,
    state: "idle",
    anim: "idle",
    animT: 0,
    flash: 0,
    hurtT: 0,
    iframe: 0,
    cd: 20 + Math.floor(Math.random() * 20),
    specialT: 70 + Math.floor(Math.random() * 40),
    swingHits: new Set(),
    scored: false,
    dmg: spec.dmg,
    speed: spec.speed,
    range: spec.range,
    score: spec.score,
  };
  m.enemies.push(e);
  return e;
}

function spawnWave(m) {
  if (m.labyrinth) {
    const rooms = mazeFloors(m.maze, ".*");
    const open = (rooms.length ? rooms : mazeFloors(m.maze)).filter((cell) => m.players.every((p) => Math.hypot(cell.x - p.x, cell.z - p.z) > 160));
    const pool = open.length ? open : mazeFloors(m.maze);
    if (!pool.length) return;
    const wave = m.map.waves[m.wave] || [];
    let i = 0;
    for (const group of wave) {
      for (let n = 0; n < group.n; n += 1) {
        const at = pool[(i * 5 + 1) % pool.length];
        spawnEnemy(m, group.kind, at.x, at.z, i % 2);
        i += 1;
      }
    }
    return;
  }
  const wave = m.map.waves[m.wave] || [];
  const viewRight = m.cam + VIEW_W;
  const furthest = m.players.reduce((s, p) => Math.max(s, p.x), 0);
  const base = Math.max(viewRight + 16, furthest + 90);
  let i = 0;
  for (const group of wave) {
    for (let n = 0; n < group.n; n += 1) {
      const x = Math.min(m.map.width - 64, base + i * 46);
      const z = Z_MIN + ((i * 29) % (Z_MAX - Z_MIN));
      spawnEnemy(m, group.kind, x, z, i % 2);
      i += 1;
    }
  }
}

function decayShake(m) {
  if (m.shake > 0) m.shake *= 0.78;
  if (m.shake < 0.35) m.shake = 0;
}

function updateCamera(m) {
  if (!m.players.length) return;
  if (m.versus) {
    const xs = m.players.map((p) => p.x);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const target = clamp(mid - VIEW_W / 2, 70, 1030 - VIEW_W);
    m.cam += (target - m.cam) * 0.14;
    return;
  }
  const mid = m.players.reduce((s, p) => s + p.x, 0) / m.players.length;
  let focus = mid;
  const living = m.enemies.filter((e) => e.state !== "out");
  if (living.length) {
    const ex = living.reduce((s, e) => s + e.x, 0) / living.length;
    focus = mid * 0.62 + ex * 0.38;
  }
  const target = clamp(focus - VIEW_W / 2, 0, Math.max(0, m.map.width - VIEW_W));
  m.cam += (target - m.cam) * 0.1;
}

function integrate(m, ent, driven) {
  ent.x += ent.vx;
  ent.z += ent.vz;
  if (ent.y > 0 || ent.vy > 0) ent.vy -= 0.5;
  ent.y += ent.vy;
  if (ent.y <= 0) {
    ent.y = 0;
    ent.vy = 0;
  }
  if (!driven) {
    ent.vx *= 0.72;
    ent.vz *= 0.62;
  }
  if (m.versus) {
    ent.x = clamp(ent.x, 70, 1030);
    ent.z = 58;
  } else {
    ent.x = clamp(ent.x, 36, m.map.width - 36);
    ent.z = clamp(ent.z, Z_MIN, Z_MAX);
  }
}

function separateEnemies(list) {
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (a.state === "out" || b.state === "out") continue;
      let dx = b.x - a.x;
      const dz = b.z - a.z;
      if (Math.abs(dx) < 20 && Math.abs(dz) < 14) {
        if (dx === 0) dx = 0.4;
        const sx = Math.sign(dx) * 0.55;
        a.x -= sx;
        b.x += sx;
        const sz = Math.sign(dz || 1) * 0.25;
        a.z -= sz;
        b.z += sz;
      }
    }
  }
}

function addGauge(m, n) {
  if (m.phase === "allout") return;
  m.gauge = Math.min(100, m.gauge + n);
}

function markKill(m, e, p) {
  if (e.scored) return;
  e.scored = true;
  const combo = p ? p.combo : 1;
  const mul = 1 + Math.min(12, combo) * 0.1;
  m.score += Math.round(e.score * mul);
  m.events.push({ kind: "ko", x: r1(e.x), z: r1(e.z), name: e.name });
  if (e.kind === "boss") {
    m.pickups.push({ id: "p" + nid(m), kind: "hp", x: e.x - 16, z: e.z, life: 520 });
    m.pickups.push({ id: "p" + nid(m), kind: "sp", x: e.x + 16, z: e.z, life: 520 });
  } else if (Math.random() < 0.5) {
    m.pickups.push({
      id: "p" + nid(m),
      kind: Math.random() < 0.55 ? "hp" : "sp",
      x: e.x,
      z: e.z,
      life: 460,
    });
  }
}

export function damageEnemy(m, e, amount, opts = {}) {
  if (!e || e.state === "out" || e.hp <= 0) return false;
  if (!opts.pierce && e.iframe > 0) return false;
  const p = opts.by || null;
  if (p && e.lastHit && e.lastHit.id !== p.id && m.tick - e.lastHit.tick <= 18) {
    amount += 8;
    m.stats.syncs += 1;
    m.score += 60;
    m.events.push({ kind: "sync", x: r1(e.x), z: r1(e.z) });
  }
  if (p) e.lastHit = { id: p.id, tick: m.tick };

  e.hp -= amount;
  e.flash = opts.launch ? 8 : 5;
  e.iframe = opts.pierce ? 0 : 3;
  const kx = e.x - (opts.sourceX ?? e.x - 1);
  const kz = e.z - (opts.sourceZ ?? e.z);
  const kl = Math.hypot(kx, kz) || 1;
  const push = opts.launch ? 6.4 : 5.2;
  e.vx = (kx / kl) * push;
  e.vz = (kz / kl) * push;
  e.facing = kx < 0 ? 1 : -1;
  if (opts.launch) e.vy = 5.4;
  e.hurtT = opts.launch ? 18 : 10;
  e.state = e.hp <= 0 ? "out" : "hurt";
  if (e.hp <= 0) {
    e.hurtT = 32;
    markKill(m, e, p);
  } else {
    m.events.push({
      kind: "hit",
      x: r1(e.x),
      z: r1(e.z),
      y: r1(e.y),
      dmg: Math.round(amount),
      launch: !!opts.launch,
      by: p?.id || "",
    });
  }
  if (p && !p.ko) {
    p.combo += 1;
    p.comboT = 75;
    if (p.combo > m.stats.maxCombo) m.stats.maxCombo = p.combo;
    p.sp = Math.min(p.maxSp, p.sp + 3.5);
  }
  addGauge(m, opts.launch ? 14 : 8);
  m.shake = Math.max(m.shake, opts.launch ? 3 : 1.6);
  if (!m.labyrinth) m.hitstop = Math.max(m.hitstop, opts.launch ? 3 : 2);
  return true;
}

function hurtPlayer(m, p, src, dmg) {
  if (p.ko || p.invuln > 0 || m.phase === "allout") return false;
  const guarding = p.guarding && p.y <= 1;
  const amount = guarding ? Math.max(1, Math.round(dmg * 0.22)) : dmg;
  p.hp -= amount;
  p.flash = 8;
  p.combo = 0;
  p.comboT = 0;
  const fromFighter = src && src.charId;
  p.invuln = guarding ? 6 : (fromFighter ? 3 : 8);
  p.hurtT = guarding ? 4 : 6;
  const kx = p.x - (src?.x ?? p.x - 1);
  const kz = p.z - (src?.z ?? p.z);
  const kl = Math.hypot(kx, kz) || 1;
  const push = guarding ? 2.2 : 5.6;
  p.vx = (kx / kl) * push;
  p.vz = (kz / kl) * push;
  p.state = "hurt";
  p.anim = "hurt";
  p.animT = 0;
  p.guarding = false;
  m.shake = Math.max(m.shake, 2.4);
  if (!m.labyrinth) m.hitstop = Math.max(m.hitstop, 2);
  m.events.push({
    kind: "phit",
    x: r1(p.x),
    z: r1(p.z),
    y: r1(p.y),
    dmg: amount,
    who: p.id,
    guard: guarding,
  });
  if (p.hp <= 0) {
    p.hp = 0;
    p.ko = true;
    p.state = "ko";
    p.anim = "ko";
    p.y = 0;
    p.vy = 0;
    p.vx = 0;
    m.stats.downs += 1;
    m.events.push({ kind: "down", x: r1(p.x), z: r1(p.z), who: p.id });
  }
  return true;
}

function yClose(a, b) {
  return Math.abs((a.y || 0) - (b.y || 0)) < 30;
}

function beginAttack(p, step) {
  p.state = "attack";
  p.comboStep = step;
  p.animT = 0;
  p.buffer = "";
  p.swingHits = new Set();
  p.anim = step === 2 ? "kick" : "punch";
  p.guarding = false;
  if (p.y > 1) p.airSwung = true;
}

function hitNear(m, p, dmg, reach) {
  const hx = p.x + p.facing * Math.min(18, reach * 0.35);
  for (const e of m.enemies) {
    if (e.state === "out" || p.swingHits.has(e.id)) continue;
    if (Math.abs(e.x - hx) < reach && Math.abs(e.z - p.z) < reach * 0.7 && yClose(p, e)) {
      p.swingHits.add(e.id);
      damageEnemy(m, e, dmg, { by: p, launch: false, sourceX: p.x });
    }
  }
  if (!m.versus) return;
  for (const o of m.players) {
    if (o.id === p.id || o.ko || p.swingHits.has(o.id)) continue;
    if (Math.abs(o.x - hx) < reach && Math.abs(o.z - p.z) < 24 && yClose(p, o)) {
      p.swingHits.add(o.id);
      hurtPlayer(m, o, p, dmg);
      addGauge(m, 8);
    }
  }
}

function startBurst(m, p) {
  if (p.sp < 16 || p.y > 1 || p.dashCd > 0) return false;
  p.sp -= 16;
  p.state = "dash";
  p.anim = "dash";
  p.animT = 0;
  p.dashCd = 26;
  p.burstT = 7;
  p.vx = p.facing * 7.4;
  p.invuln = Math.max(p.invuln, 6);
  p.swingHits = new Set();
  p.guarding = false;
  m.events.push({
    kind: "persona",
    x: r1(p.x),
    z: r1(p.z),
    name: "Impulso",
    who: p.charId,
    id: p.id,
    facing: p.facing,
  });
  return true;
}

function startPulse(m, p) {
  if (p.sp < 20 || p.personaCd > 0 || p.y > 1) return false;
  p.sp -= 20;
  p.state = "cast";
  p.anim = "cast";
  p.animT = 0;
  p.castKind = "pulse";
  p.personaCd = 16;
  p.swingHits = new Set();
  p.guarding = false;
  p.buffer = "";
  m.events.push({
    kind: "persona",
    x: r1(p.x),
    z: r1(p.z),
    name: "Pulso",
    who: p.charId,
    id: p.id,
    facing: p.facing,
  });
  m.shake = Math.max(m.shake, 4);
  return true;
}

function startCast(m, p) {
  const ch = getCharacter(p.charId);
  if (p.sp < ch.spCost || p.personaCd > 0) return false;
  p.sp -= ch.spCost;
  p.state = "cast";
  p.anim = "cast";
  p.animT = 0;
  p.swingHits = new Set();
  p.personaCd = 18;
  p.castKind = "skill";
  p.guarding = false;
  p.buffer = "";
  m.events.push({
    kind: "persona",
    x: r1(p.x),
    z: r1(p.z),
    name: ch.skill,
    who: p.charId,
    id: p.id,
    facing: p.facing,
  });
  m.shake = Math.max(m.shake, 5);
  if (ch.cast !== "wave") {
    m.projectiles.push({
      id: "j" + nid(m),
      ownerId: p.id,
      kind: "estouro",
      from: "player",
      x: p.x + p.facing * 22,
      z: p.z,
      y: 10,
      vx: p.facing * 6.6,
      damage: 18,
      life: 30,
      hits: new Set(),
      grounded: false,
    });
  }
  return true;
}

function revive(m, ally, by) {
  const ch = getCharacter(ally.charId);
  ally.ko = false;
  ally.hp = Math.round(ch.maxHp * 0.46);
  ally.sp = Math.max(ally.sp, 20);
  ally.state = "idle";
  ally.anim = "idle";
  ally.invuln = 46;
  ally.flash = 10;
  ally.y = 0;
  ally.vy = 0;
  m.events.push({ kind: "revive", x: r1(ally.x), z: r1(ally.z), who: by.id });
}

function downedAlly(m, p) {
  let best = null;
  let bestD = 34;
  for (const o of m.players) {
    if (o.id === p.id || !o.ko) continue;
    const d = Math.abs(o.x - p.x) + Math.abs(o.z - p.z);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

function applyMelee(m, p) {
  const active = p.anim === "kick" ? p.animT >= 4 && p.animT <= 8 : p.animT >= 3 && p.animT <= 7;
  if (!active) return;
  const reach = p.anim === "kick" ? 28 : 22;
  const hx = p.x + p.facing * reach;
  const launch = p.comboStep === 2;
  const table = DMG[p.charId] || DMG.joao;
  const dmg = table[p.comboStep] || table[0];
  for (const e of m.enemies) {
    if (e.state === "out" || p.swingHits.has(e.id)) continue;
    if (Math.abs(e.x - hx) < (launch ? 22 : 18) && Math.abs(e.z - p.z) < 16 && yClose(p, e)) {
      p.swingHits.add(e.id);
      damageEnemy(m, e, dmg, { by: p, launch, sourceX: p.x });
    }
  }
  if (!m.versus) return;
  for (const o of m.players) {
    if (o.id === p.id || o.ko || p.swingHits.has(o.id)) continue;
    if (Math.abs(o.x - hx) < (launch ? 26 : 22) && Math.abs(o.z - p.z) < 20 && yClose(p, o)) {
      p.swingHits.add(o.id);
      hurtPlayer(m, o, p, dmg);
      if (!p.ko) {
        p.combo += 1;
        p.comboT = 75;
        if (p.combo > m.stats.maxCombo) m.stats.maxCombo = p.combo;
        p.sp = Math.min(p.maxSp, p.sp + 3.5);
      }
      addGauge(m, launch ? 14 : 8);
      m.hitstop = Math.max(m.hitstop, launch ? 3 : 2);
    }
  }
}

function applyCast(m, p) {
  if (getCharacter(p.charId).cast !== "wave") return;
  if (p.animT < 6 || p.animT > 16) return;
  for (const e of m.enemies) {
    if (e.state === "out" || p.swingHits.has(e.id)) continue;
    const dx = (e.x - p.x) * p.facing;
    if (dx > 6 && dx < 96 && Math.abs(e.z - p.z) < 30 && yClose(p, e)) {
      p.swingHits.add(e.id);
      damageEnemy(m, e, 28, { by: p, launch: true, sourceX: p.x, pierce: true });
    }
  }
  if (!m.versus) return;
  for (const o of m.players) {
    if (o.id === p.id || o.ko || p.swingHits.has(o.id)) continue;
    const dx = (o.x - p.x) * p.facing;
    if (dx > 6 && dx < 96 && Math.abs(o.z - p.z) < 30 && yClose(p, o)) {
      p.swingHits.add(o.id);
      hurtPlayer(m, o, p, 28);
      addGauge(m, 14);
    }
  }
}

function triggerAllout(m, byId) {
  const by = m.players.find((p) => p.id === byId && !p.ko) || m.players.find((p) => !p.ko) || m.players[0];
  if (m.versus && by) {
    for (const p of m.players) {
      if (p.id === by.id || p.ko) continue;
      p.invuln = 0;
      hurtPlayer(m, p, by, 36);
    }
  }
  m.phase = "allout";
  m.phaseT = 0;
  m.gauge = 0;
  m.shake = 12;
  m.hitstop = 5;
  m.score += 220;
  m.stats.allouts += 1;
  m.events.push({ kind: "allout", x: m.cam + VIEW_W / 2, z: 60 });
  for (const e of m.enemies) {
    if (e.state === "out" || e.hp <= 0) continue;
    damageEnemy(m, e, 46, { by, launch: true, sourceX: e.x - e.facing, pierce: true });
  }
}

function updatePlayer(m, p) {
  const inp = m.inputBuf.get(p.id) || emptyInput();
  const prev = p.prev || emptyInput();
  const edge = (k) => inp[k] && !prev[k];

  p.invuln = Math.max(0, p.invuln - 1);
  p.flash = Math.max(0, p.flash - 1);
  p.dashCd = Math.max(0, p.dashCd - 1);
  p.personaCd = Math.max(0, p.personaCd - 1);
  if (!p.ko) p.sp = Math.min(p.maxSp, p.sp + 0.075);
  if (p.comboT > 0) p.comboT -= 1;
  else if (p.state !== "attack") {
    p.combo = 0;
    p.comboStep = 0;
  }
  if (p.bufferT > 0) p.bufferT -= 1;
  else p.buffer = "";
  if (p.y <= 1) p.airSwung = false;

  if (edge("attack")) {
    p.buffer = "attack";
    p.bufferT = 14;
  }
  if (edge("jump")) p.wantJump = 8;
  else if (p.wantJump > 0) p.wantJump -= 1;
  const wantPersona = edge("persona");
  const wantDash = edge("dash");
  const wantBurst = edge("burst");
  const wantPulse = edge("pulse");
  const wantAllout = edge("allout");

  const foeUp = m.versus
    ? m.players.some((o) => o.id !== p.id && !o.ko)
    : m.enemies.some((e) => e.hp > 0 && e.state !== "out");
  if (wantAllout && m.gauge >= 100 && m.phase === "fight" && foeUp) {
    triggerAllout(m, p.id);
  }

  if (p.ko) {
    p.anim = "ko";
    p.state = "ko";
    p.vx = 0;
    p.vz = 0;
    p.y = 0;
    p.prev = { ...inp };
    return;
  }

  let driven = false;

  if (p.state === "hurt") {
    p.hurtT -= 1;
    p.anim = "hurt";
    if (p.hurtT <= 0) p.state = p.y > 1 ? "jump" : "idle";
  } else if (p.state === "cast") {
    p.anim = "cast";
    p.animT += 1;
    if (p.castKind === "pulse") {
      if (p.animT === 8) hitNear(m, p, 14, 54);
    } else applyCast(m, p);
    if (p.animT > 24) {
      p.castKind = "";
      p.state = p.y > 1 ? "jump" : "idle";
    }
  } else if (p.state === "dash") {
    p.anim = "dash";
    p.animT += 1;
    p.vx = p.facing * (p.burstT > 0 ? 7.4 : 6.5);
    p.vz = 0;
    driven = true;
    if (p.burstT > 0) {
      p.burstT -= 1;
      if (p.animT === 3) hitNear(m, p, 12, 26);
    }
    if (p.buffer === "attack") {
      p.burstT = 0;
      beginAttack(p, 0);
    } else if (p.animT > (p.burstT > 0 ? 10 : 8)) {
      p.burstT = 0;
      p.state = "idle";
    }
  } else if (p.state === "attack") {
    p.animT += 1;
    p.anim = p.comboStep === 2 ? "kick" : "punch";
    applyMelee(m, p);
    if (p.buffer === "attack" && p.y <= 1 && p.animT >= 8 && p.comboStep < 2) {
      beginAttack(p, p.comboStep + 1);
    } else if (p.animT > 15) {
      p.state = p.y > 1 ? "jump" : "idle";
    }
  }

  const locked = p.state === "hurt" || p.state === "cast" || p.state === "dash" || p.state === "attack";

  if (!locked) {
    if (wantDash && p.dashCd <= 0 && p.y <= 1) {
      p.burstT = 0;
      p.state = "dash";
      p.anim = "dash";
      p.animT = 0;
      p.dashCd = 32;
      p.invuln = Math.max(p.invuln, 8);
      p.vx = p.facing * 6.5;
      driven = true;
    } else if (wantBurst && startBurst(m, p)) {
      driven = true;
    } else if (wantPulse && startPulse(m, p)) {
      driven = false;
    } else if (wantPersona && startCast(m, p)) {
      driven = false;
    } else if (p.buffer === "attack") {
      const ally = !m.versus && p.y <= 1 ? downedAlly(m, p) : null;
      if (ally) {
        revive(m, ally, p);
        beginAttack(p, 0);
      } else if (!(p.y > 1 && p.airSwung)) beginAttack(p, 0);
    } else {
      let mx = 0;
      let mz = 0;
      if (inp.left) mx -= 1;
      if (inp.right) mx += 1;
      if (!m.versus && inp.up) mz -= 1;
      if (!m.versus && inp.down) mz += 1;
      if (m.versus) {
        mz = 0;
        p.z = 58;
      }
      const mag = Math.hypot(mx, mz) || 1;
      mx /= mag;
      mz /= mag;
      if (mx > 0.2) p.facing = 1;
      else if (mx < -0.2) p.facing = -1;
      else if (m.versus) {
        const foe = m.players.find((o) => o.id !== p.id);
        if (foe) p.facing = foe.x >= p.x ? 1 : -1;
      }

      const ch = getCharacter(p.charId);
      const guarding = !!inp.guard && p.y <= 1;
      p.guarding = guarding;
      const speed = ch.speed * (guarding ? 0.42 : 1);
      p.vx = mx * speed;
      p.vz = mz * speed * 0.78;
      driven = true;

      if (p.wantJump > 0 && p.y <= 1) {
        p.vy = 6.45;
        p.y = 0.2;
        p.wantJump = 0;
      }

      if (p.y > 1) {
        p.state = "jump";
        p.anim = "jump";
        p.guarding = false;
      } else if (guarding) {
        p.state = "guard";
        p.anim = "guard";
      } else if (Math.abs(mx) > 0.1 || Math.abs(mz) > 0.1) {
        p.state = "walk";
        p.anim = Math.floor(m.tick / 6) % 2 === 0 ? "walkA" : "walkB";
      } else {
        p.state = "idle";
        p.anim = "idle";
      }
    }
  }

  if (p.state !== "ko") integrate(m, p, driven && p.state !== "hurt");
  p.prev = { ...inp };
}

function nearestPlayer(m, e) {
  let best = null;
  let bestD = 1e9;
  for (const p of m.players) {
    if (p.ko) continue;
    const d = Math.abs(p.x - e.x) + Math.abs(p.z - e.z) * 1.35;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function updateEnemy(m, e) {
  e.flash = Math.max(0, e.flash - 1);
  e.iframe = Math.max(0, e.iframe - 1);
  e.cd = Math.max(0, e.cd - 1);
  e.animT += 1;

  if (e.state === "out") {
    e.anim = "ko";
    integrate(m, e, false);
    return;
  }
  if (e.state === "hurt") {
    e.anim = "hurt";
    e.hurtT -= 1;
    integrate(m, e, false);
    if (e.hurtT <= 0 && e.hp > 0) e.state = "idle";
    return;
  }

  const target = nearestPlayer(m, e);
  if (!target) {
    e.state = "idle";
    e.anim = "idle";
    e.vx = 0;
    e.vz = 0;
    integrate(m, e, false);
    return;
  }

  const dx = target.x - e.x;
  const dz = target.z - e.z;
  const adx = Math.abs(dx);
  const spec = KIND[e.kind] || KIND.capanga;

  if (e.state === "windup") {
    e.anim = "punch";
    e.facing = dx >= 0 ? 1 : -1;
    e.vx = 0;
    e.vz = 0;
    e.animT += 0;
    if (e.animT >= spec.wind) {
      e.state = "strike";
      e.animT = 0;
      e.swingHits = new Set();
      e.facing = dx >= 0 ? 1 : -1;
    }
    integrate(m, e, false);
    return;
  }

  if (e.state === "strike") {
    e.anim = "punch";
    const lunge = e.kind === "sombra" ? 2.8 : e.kind === "boss" ? 1.5 : 1.15;
    e.vx = e.facing * lunge;
    e.vz = 0;
    const hx = e.x + e.facing * (e.kind === "boss" ? 30 : 22);
    for (const p of m.players) {
      if (p.ko || e.swingHits.has(p.id)) continue;
      const wide = e.kind === "boss" ? 26 : 16;
      if (Math.abs(p.x - hx) < wide && Math.abs(p.z - e.z) < 15 && p.y < 26) {
        e.swingHits.add(p.id);
        hurtPlayer(m, p, e, e.dmg);
      }
    }
    integrate(m, e, true);
    if (e.animT >= spec.strike) {
      e.state = "recover";
      e.animT = 0;
    }
    return;
  }

  if (e.state === "recover") {
    e.anim = "idle";
    e.vx = 0;
    integrate(m, e, false);
    if (e.animT >= spec.recover) {
      e.state = "idle";
      e.cd = spec.cd;
    }
    return;
  }

  e.facing = dx >= 0 ? 1 : -1;
  let mx = 0;
  let mz = 0;
  const aligned = Math.abs(dz) < 12;
  const inRange = adx < e.range && aligned;

  if (e.kind === "boss" && e.specialT <= 0 && adx < 240 && adx > 50) {
    e.specialT = 120;
    m.projectiles.push({
      id: "j" + nid(m),
      ownerId: e.id,
      kind: "orb",
      from: "enemy",
      x: e.x + e.facing * 24,
      z: e.z,
      y: 0,
      vx: e.facing * 2.7,
      damage: e.kind === "boss" ? 13 : 10,
      life: 110,
      hits: new Set(),
      grounded: true,
    });
    m.events.push({ kind: "orb", x: r1(e.x), z: r1(e.z) });
  } else if (e.specialT > 0 && e.kind === "boss") e.specialT -= 1;

  if (inRange && e.cd <= 0) {
    e.state = "windup";
    e.animT = 0;
    e.anim = "punch";
    e.vx = 0;
    e.vz = 0;
    integrate(m, e, false);
    return;
  }

  if (e.kind === "sombra" && adx < 34 && aligned) {
    mx = -Math.sign(dx || 1);
    mz = Math.sign(dz || 0) * 0.3;
  } else {
    if (!aligned) mz = Math.sign(dz);
    if (adx > 18) mx = Math.sign(dx || 1);
  }

  const moving = Math.abs(mx) > 0 || Math.abs(mz) > 0;
  e.vx = mx * e.speed;
  e.vz = mz * e.speed * 0.85;
  e.anim = moving ? (Math.floor(m.tick / 7) % 2 === 0 ? "walkA" : "walkB") : "idle";
  e.state = "idle";
  integrate(m, e, moving);
}

function updateProjectiles(m) {
  for (const pr of m.projectiles) {
    pr.x += pr.vx;
    pr.life -= 1;
    if (pr.from === "player") {
      const owner = m.players.find((p) => p.id === pr.ownerId) || null;
      for (const e of m.enemies) {
        if (e.state === "out" || pr.hits.has(e.id)) continue;
        if (Math.abs(e.x - pr.x) < 20 && Math.abs(e.z - pr.z) < 18 && (pr.grounded ? e.y < 24 : true)) {
          pr.hits.add(e.id);
          damageEnemy(m, e, pr.damage, { by: owner, launch: false, sourceX: pr.x - pr.vx });
        }
      }
      if (m.versus) {
        for (const p of m.players) {
          if (!owner || p.id === owner.id || p.ko || pr.hits.has(p.id)) continue;
          if (Math.abs(p.x - pr.x) < 20 && Math.abs(p.z - pr.z) < 16 && (pr.grounded ? p.y < 24 : true)) {
            pr.hits.add(p.id);
            hurtPlayer(m, p, { x: pr.x - pr.vx, charId: owner.charId }, pr.damage);
          }
        }
      }
    } else {
      for (const p of m.players) {
        if (p.ko || pr.hits.has(p.id)) continue;
        if (Math.abs(p.x - pr.x) < 16 && Math.abs(p.z - pr.z) < 14) {
          if (pr.grounded && p.y > 22) continue;
          pr.hits.add(p.id);
          hurtPlayer(m, p, pr, pr.damage);
        }
      }
    }
  }
  m.projectiles = m.projectiles.filter((pr) => pr.life > 0 && pr.x > -40 && pr.x < m.map.width + 40);
}

function updatePickups(m) {
  for (const pk of m.pickups) {
    pk.life -= 1;
    if (pk.life <= 0 || pk.got) continue;
    for (const p of m.players) {
      if (p.ko) continue;
      if (Math.abs(p.x - pk.x) < 22 && Math.abs(p.z - pk.z) < 16) {
        pk.got = true;
        if (pk.kind === "hp") p.hp = Math.min(p.maxHp, p.hp + 36);
        else p.sp = Math.min(p.maxSp, p.sp + 34);
        m.events.push({ kind: "pickup", x: r1(pk.x), z: r1(pk.z), item: pk.kind, who: p.id });
      }
    }
  }
  m.pickups = m.pickups.filter((pk) => !pk.got && pk.life > 0);
}

function cleanupEnemies(m) {
  m.enemies = m.enemies.filter((e) => !(e.state === "out" && e.hurtT <= 0 && e.y <= 0 && e.animT > 24));
  for (const e of m.enemies) if (e.state === "out") e.hurtT -= 1;
}

function separateFighters(m) {
  if (!m.versus) return;
  const [a, b] = m.players;
  if (!a || !b || a.ko || b.ko) return;
  const busy = (p) => p.state === "attack" || p.state === "cast" || p.state === "hurt" || p.state === "dash";
  if (busy(a) || busy(b)) return;
  const dx = b.x - a.x;
  if (Math.abs(dx) >= 20) return;
  const push = Math.sign(dx || 1) * 0.6;
  a.x -= push;
  b.x += push;
}

function driveCpu(m) {
  if (!m.versus || m.phase === "clear" || m.phase === "fail") return;
  for (const p of m.players) {
    if (!p.cpu || p.ko) continue;
    const foe = m.players.find((o) => o.id !== p.id && !o.ko);
    const input = emptyInput();
    if (foe && m.phase === "fight") {
      const dx = foe.x - p.x;
      const adx = Math.abs(dx);
      if (adx > 46) {
        input.right = dx > 0;
        input.left = dx < 0;
      } else if (adx < 26 && m.tick % 48 === 0) {
        input.left = dx > 0;
        input.right = dx < 0;
      }
      if (adx < 54 && m.tick % 22 === 0) input.attack = true;
      if (adx < 96 && p.sp >= 28 && m.tick % 96 === 0) input.persona = true;
      if (adx > 70 && m.tick % 80 === 0) input.dash = true;
      if (foe.state === "attack" && adx < 42) input.guard = true;
      if (m.gauge >= 100 && m.tick % 18 === 0) input.allout = true;
    }
    setInput(m, p.id, input);
  }
}

function checkWave(m) {
  if (m.versus) return;
  if (m.phase !== "fight") return;
  if (m.enemies.some((e) => e.state !== "out" && e.hp > 0)) return;
  if (m.enemies.length) return;
  if (m.wave + 1 >= m.map.waves.length) {
    m.phase = "clear";
    m.phaseT = 0;
    m.events.push({ kind: "clear" });
    return;
  }
  m.phase = "breath";
  m.phaseT = 0;
}

function checkFail(m) {
  if (!m.players.length) return;
  if (m.versus) {
    const down = m.players.filter((p) => p.ko);
    if (down.length > 0 && down.length < m.players.length) {
      m.downT += 1;
      if (m.downT >= 40) {
        const winner = m.players.find((p) => !p.ko);
        m.winnerId = winner ? winner.id : "";
        m.phase = "clear";
        m.phaseT = 0;
        m.score += 500;
        m.events.push({ kind: "win", who: m.winnerId });
      }
    } else if (down.length >= m.players.length) {
      m.downT += 1;
      if (m.downT >= 40) {
        m.phase = "fail";
        m.phaseT = 0;
        m.events.push({ kind: "fail" });
      }
    } else m.downT = 0;
    return;
  }
  if (m.players.every((p) => p.ko)) {
    m.downT += 1;
    if (m.downT >= 75) {
      m.phase = "fail";
      m.phaseT = 0;
      m.events.push({ kind: "fail" });
    }
  } else m.downT = 0;
}

export function computeGrade(m) {
  if (m.phase === "fail") return "C";
  const downs = m.stats.downs;
  if (downs === 0 && m.score >= 2600 && m.stats.maxCombo >= 8) return "S";
  if (downs <= 2 && m.score >= 1800) return "A";
  if (m.phase === "clear") return "B";
  return "C";
}

function finalize(m) {
  updateCamera(m);
  decayShake(m);
  m.stats.time = Math.round(m.tick / 30);
  if ((m.phase === "clear" || m.phase === "fail") && !m.graded) {
    m.graded = true;
    m.stats.grade = computeGrade(m);
  }
}

function mazeSpot(maze, mark) {
  for (let r = 0; r < maze.length; r += 1) {
    const c = maze[r].indexOf(mark);
    if (c >= 0) return { x: (c + 0.5) * TILE, z: (r + 0.5) * TILE };
  }
  return { x: TILE * 1.5, z: TILE * 1.5 };
}

function mazeFloors(maze, marks) {
  const cells = [];
  (maze || []).forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === "#" || row[c] === "c" || row[c] === "o") continue;
      if (marks && !marks.includes(row[c])) continue;
      cells.push({ x: (c + 0.5) * TILE, z: (r + 0.5) * TILE });
    }
  });
  return cells;
}

function mazeSolid(maze, x, z) {
  const c = Math.floor(x / TILE);
  const r = Math.floor(z / TILE);
  const row = maze?.[r];
  if (!row || c < 0 || c >= row.length) return true;
  return row[c] === "#" || row[c] === "c" || row[c] === "o";
}

function pushOut(maze, ent, radius) {
  const c0 = Math.floor((ent.x - radius) / TILE) - 1;
  const c1 = Math.floor((ent.x + radius) / TILE) + 1;
  const r0 = Math.floor((ent.z - radius) / TILE) - 1;
  const r1 = Math.floor((ent.z + radius) / TILE) + 1;
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (!mazeSolid(maze, (c + 0.5) * TILE, (r + 0.5) * TILE)) continue;
      const left = c * TILE;
      const top = r * TILE;
      const right = left + TILE;
      const bottom = top + TILE;
      const nearestX = Math.max(left, Math.min(ent.x, right));
      const nearestZ = Math.max(top, Math.min(ent.z, bottom));
      let dx = ent.x - nearestX;
      let dz = ent.z - nearestZ;
      if (dx === 0 && dz === 0) {
        const leftGap = ent.x - left;
        const rightGap = right - ent.x;
        const topGap = ent.z - top;
        const bottomGap = bottom - ent.z;
        const gap = Math.min(leftGap, rightGap, topGap, bottomGap);
        if (gap === leftGap) ent.x = left - radius;
        else if (gap === rightGap) ent.x = right + radius;
        else if (gap === topGap) ent.z = top - radius;
        else ent.z = bottom + radius;
        continue;
      }
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        const push = (radius - dist) / dist;
        ent.x += dx * push;
        ent.z += dz * push;
      }
    }
  }
}

function mazeSlide(maze, ent, radius) {
  ent.x += ent.vx;
  pushOut(maze, ent, radius);
  ent.z += ent.vz;
  pushOut(maze, ent, radius);
}

function aimDir(p, inp) {
  const ax = Number(inp.aimX) || 0;
  const az = Number(inp.aimY) || 0;
  if (!ax && !az) return { x: p.facing || 1, z: 0 };
  const dx = ax - p.x;
  const dz = az - p.z;
  const len = Math.hypot(dx, dz);
  if (len < 6) return { x: p.facing || 1, z: 0 };
  return { x: dx / len, z: dz / len };
}

function mazeShoot(m, p, dir, speed, dmg, life, radius, kind) {
  m.projectiles.push({
    id: "s" + nid(m),
    kind,
    owner: p.id,
    color: p.charId,
    x: p.x + dir.x * 14,
    z: p.z + dir.z * 14,
    y: 0,
    vx: dir.x * speed,
    vz: dir.z * speed,
    life,
    dmg,
    radius,
    alive: true,
  });
  p.facing = dir.x < 0 ? -1 : 1;
}

function mazeFire(m, p, inp) {
  if (p.ko) return;
  const dir = aimDir(p, inp);
  p.aimX = p.x + dir.x * 70;
  p.aimZ = p.z + dir.z * 70;
  p.facing = dir.x < 0 ? -1 : 1;
  const edge = (key) => inp[key] && !p.prev[key];
  if (p.shotCd > 0) p.shotCd -= 1;
  if (edge("allout") && m.gauge >= 100) {
    m.gauge = 0;
    m.stats.allouts += 1;
    const base = Math.atan2(dir.z, dir.x);
    for (let i = -2; i <= 2; i += 1) {
      const a = base + i * 0.22;
      mazeShoot(m, p, { x: Math.cos(a), z: Math.sin(a) }, 7, 16, 28, 7, "fan");
    }
    return;
  }
  if (edge("persona") && p.sp >= 24) {
    p.sp -= 24;
    const wide = p.charId === "cecilia";
    mazeShoot(m, p, dir, wide ? 6.4 : 8, wide ? 18 : 16, 34, wide ? 12 : 8, "skill");
    return;
  }
  if (edge("burst") && p.sp >= 16) {
    p.sp -= 16;
    mazeShoot(m, p, dir, 11, 12, 20, 7, "burst");
    return;
  }
  if (edge("pulse") && p.sp >= 20) {
    p.sp -= 20;
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8;
      mazeShoot(m, p, { x: Math.cos(a), z: Math.sin(a) }, 5.5, 9, 16, 6, "pulse");
    }
    return;
  }
  if (inp.attack && p.shotCd <= 0) {
    p.shotCd = 7;
    mazeShoot(m, p, dir, 8.6, 12, 46, 8, "shot");
  }
}

function mazeMove(m, p) {
  const inp = m.inputBuf.get(p.id) || emptyInput();
  p.flash = Math.max(0, p.flash - 1);
  p.invuln = Math.max(0, p.invuln - 1);
  p.hurtT = Math.max(0, p.hurtT - 1);
  p.dashCd = Math.max(0, p.dashCd - 1);
  if (p.ko) {
    p.vx = 0;
    p.vz = 0;
    p.prev = { ...inp };
    return;
  }
  p.guarding = !!inp.guard && p.hurtT <= 0;
  if (p.hurtT > 0) {
    p.vx *= 0.78;
    p.vz *= 0.78;
    if (p.y > 0) p.y = Math.max(0, p.y - 1.4);
    if (p.sp < p.maxSp) p.sp = Math.min(p.maxSp, p.sp + 0.38);
    mazeSlide(m.maze, p, 12);
    p.anim = "hurt";
    p.state = "hurt";
    p.prev = { ...inp };
    return;
  }
  const edge = (key) => inp[key] && !p.prev[key];
  const moveX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const moveZ = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
  const moveLen = Math.hypot(moveX, moveZ);
  if (edge("dash") && p.dashCd <= 0) {
    const dir = moveLen > 0 ? { x: moveX / moveLen, z: moveZ / moveLen } : aimDir(p, inp);
    p.vx = dir.x * 8;
    p.vz = dir.z * 8;
    p.dashCd = 18;
    p.invuln = Math.max(p.invuln, 8);
  } else if (edge("jump") && p.dashCd <= 0) {
    const dir = moveLen > 0 ? { x: moveX / moveLen, z: moveZ / moveLen } : aimDir(p, inp);
    p.vx = dir.x * 5;
    p.vz = dir.z * 5;
    p.y = 10;
    p.dashCd = 14;
    p.invuln = Math.max(p.invuln, 6);
  } else if (p.dashCd > 8) {
    p.vx *= 0.9;
    p.vz *= 0.9;
  } else {
    const speed = getCharacter(p.charId).speed * (p.guarding ? 0.55 : 1);
    const tx = moveLen > 0 ? (moveX / moveLen) * speed : 0;
    const tz = moveLen > 0 ? (moveZ / moveLen) * speed : 0;
    p.vx += (tx - p.vx) * 0.42;
    p.vz += (tz - p.vz) * 0.42;
    if (!moveLen && Math.hypot(p.vx, p.vz) < 0.08) {
      p.vx = 0;
      p.vz = 0;
    }
  }
  if (p.y > 0) p.y = Math.max(0, p.y - 1.4);
  if (p.sp < p.maxSp) {
    const still = !moveLen && p.dashCd <= 8;
    p.sp = Math.min(p.maxSp, p.sp + (still ? 0.72 : 0.38));
  }
  mazeSlide(m.maze, p, 12);
  mazeFire(m, p, inp);
  p.anim = p.y > 2 ? "jump" : Math.abs(p.vx) + Math.abs(p.vz) > 0.4 ? "dash" : "idle";
  p.state = p.hurtT > 0 ? "hurt" : p.guarding ? "guard" : p.anim === "dash" ? "run" : "idle";
  p.prev = { ...inp };
}

function shotReaches(x0, z0, x1, z1, tx, tz, reach) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len2 = dx * dx + dz * dz;
  let t = 0;
  if (len2 > 0) t = Math.max(0, Math.min(1, ((tx - x0) * dx + (tz - z0) * dz) / len2));
  const px = x0 + dx * t;
  const pz = z0 + dz * t;
  return Math.hypot(tx - px, tz - pz) <= reach;
}

function mazeShots(m) {
  for (const pr of m.projectiles) {
    if (!pr.alive) continue;
    const x0 = pr.x;
    const z0 = pr.z;
    pr.x += pr.vx;
    pr.z += pr.vz;
    pr.life -= 1;
    const reachFor = (ent) => (ent.charId ? 16 : 14) + (pr.radius || 8) + 8;
    const owner = m.players.find((p) => p.id === pr.owner) || null;
    const hitFrom = owner || { x: x0, z: z0, charId: pr.color };
    for (const e of m.enemies) {
      if (!pr.alive || e.state === "out" || e.hp <= 0) continue;
      if (!shotReaches(x0, z0, pr.x, pr.z, e.x, e.z, reachFor(e))) continue;
      if (damageEnemy(m, e, pr.dmg, { by: owner, sourceX: x0, sourceZ: z0 })) pr.alive = false;
    }
    if (pr.alive) {
      for (const p of m.players) {
        if (p.id === pr.owner || p.ko) continue;
        if (!shotReaches(x0, z0, pr.x, pr.z, p.x, p.z, reachFor(p))) continue;
        if (hurtPlayer(m, p, { ...hitFrom, x: x0, z: z0 }, pr.dmg)) pr.alive = false;
      }
    }
    if (pr.life <= 0 || mazeSolid(m.maze, pr.x, pr.z)) pr.alive = false;
  }
  m.projectiles = m.projectiles.filter((pr) => pr.alive && pr.life > 0);
}

function mazeEnemy(m, e) {
  e.flash = Math.max(0, e.flash - 1);
  e.iframe = Math.max(0, e.iframe - 1);
  if (e.state === "out" || e.hp <= 0) {
    e.state = "out";
    e.animT += 1;
    return;
  }
  e.hurtT = Math.max(0, e.hurtT - 1);
  if (e.hurtT > 0) {
    mazeSlide(m.maze, e, 10);
    e.vx *= 0.82;
    e.vz *= 0.82;
    return;
  }
  const living = m.players.filter((p) => !p.ko);
  if (!living.length) return;
  living.sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z));
  const target = living[0];
  const dx = target.x - e.x;
  const dz = target.z - e.z;
  const len = Math.hypot(dx, dz) || 1;
  e.vx = (dx / len) * e.speed * 0.55;
  e.vz = (dz / len) * e.speed * 0.55;
  e.facing = dx < 0 ? -1 : 1;
  e.anim = "idle";
  mazeSlide(m.maze, e, 10);
  if (len < 18) hurtPlayer(m, target, e, e.dmg);
}

function mazeCamera(m) {
  const living = m.players.filter((p) => !p.ko);
  const list = living.length ? living : m.players;
  if (!list.length) return;
  const mx = list.reduce((sum, p) => sum + p.x, 0) / list.length;
  const mz = list.reduce((sum, p) => sum + p.z, 0) / list.length;
  m.camX += (mx - m.camX) * 0.18;
  m.camZ += (mz - m.camZ) * 0.18;
}

function nextToward(maze, ent, tx, tz) {
  const sc = Math.floor(ent.x / TILE);
  const sr = Math.floor(ent.z / TILE);
  const gc = Math.floor(tx / TILE);
  const gr = Math.floor(tz / TILE);
  if (sc === gc && sr === gr) return { x: tx, z: tz };
  const key = (c, r) => `${c},${r}`;
  const prev = new Map();
  const start = key(sc, sr);
  prev.set(start, "");
  const q = [[sc, sr]];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    const [c, r] = q.shift();
    if (c === gc && r === gr) break;
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      const id = key(nc, nr);
      if (prev.has(id)) continue;
      if (mazeSolid(maze, (nc + 0.5) * TILE, (nr + 0.5) * TILE)) continue;
      prev.set(id, key(c, r));
      q.push([nc, nr]);
    }
  }
  const goal = key(gc, gr);
  if (!prev.has(goal)) return { x: ent.x, z: ent.z };
  let cur = goal;
  let parent = prev.get(cur);
  while (parent && parent !== start) {
    cur = parent;
    parent = prev.get(cur);
  }
  const [c, r] = cur.split(",").map(Number);
  return { x: (c + 0.5) * TILE, z: (r + 0.5) * TILE };
}

function driveMazeCpu(m) {
  if (m.phase === "clear" || m.phase === "fail") return;
  for (const p of m.players) {
    if (!p.cpu || p.ko) continue;
    const input = emptyInput();
    if (m.phase !== "fight" && m.phase !== "intro") {
      setInput(m, p.id, input);
      continue;
    }
    const ally = m.versus ? null : m.players.find((o) => o.id !== p.id && !o.ko);
    const foes = (m.versus ? m.players.filter((o) => o.id !== p.id && !o.ko) : m.enemies.filter((e) => e.state !== "out" && e.hp > 0))
      .slice()
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const foe = foes[0];
    const foeDist = foe ? Math.hypot(foe.x - p.x, foe.z - p.z) : 9999;
    const allyDist = ally ? Math.hypot(ally.x - p.x, ally.z - p.z) : 9999;
    let goal = null;
    let chase = false;
    if (m.versus && foe) {
      goal = foe;
      chase = foeDist > 54;
    } else if (foe && foeDist < allyDist && foeDist < 260) {
      goal = foe;
      chase = foeDist > 52;
    } else if (ally && allyDist > 72) {
      goal = ally;
      chase = true;
    } else if (foe) {
      goal = foe;
      chase = foeDist > 52;
    }
    if (goal) {
      const step = chase ? nextToward(m.maze, p, goal.x, goal.z) : p;
      input.aimX = goal.x;
      input.aimY = goal.z;
      if (chase) {
        input.right = step.x > p.x + 6;
        input.left = step.x < p.x - 6;
        input.down = step.z > p.z + 6;
        input.up = step.z < p.z - 6;
      }
      if (foe && foeDist < 230 && m.tick % 8 === 0) input.attack = true;
      if (foe && foeDist < 180 && p.sp >= 24 && m.tick % 90 === 0) input.persona = true;
    }
    setInput(m, p.id, input);
  }
}

function finishMaze(m) {
  mazeCamera(m);
  decayShake(m);
  m.stats.time = Math.round(m.tick / 30);
  if ((m.phase === "clear" || m.phase === "fail") && !m.graded) {
    m.graded = true;
    m.stats.grade = computeGrade(m);
  }
}

function stepMaze(m) {
  m.hitstop = 0;
  driveMazeCpu(m);
  if (m.phase === "intro") {
    m.phaseT += 1;
    for (const p of m.players) mazeMove(m, p);
    mazeShots(m);
    if (m.phaseT >= 70) {
      if (!m.versus) {
        m.wave = 0;
        spawnWave(m);
        m.events.push({ kind: "wave", n: 1, of: m.map.waves.length });
      }
      m.phase = "fight";
      m.phaseT = 0;
    }
    finishMaze(m);
    return;
  }
  if (m.phase === "breath") {
    m.phaseT += 1;
    for (const p of m.players) mazeMove(m, p);
    mazeShots(m);
    if (m.phaseT >= 42) {
      m.wave += 1;
      spawnWave(m);
      m.phase = "fight";
      m.phaseT = 0;
      m.events.push({ kind: "wave", n: m.wave + 1, of: m.map.waves.length });
    }
    finishMaze(m);
    return;
  }
  if (m.phase === "clear" || m.phase === "fail") {
    m.phaseT += 1;
    finishMaze(m);
    return;
  }
  for (const p of m.players) mazeMove(m, p);
  for (const e of m.enemies) mazeEnemy(m, e);
  mazeShots(m);
  updatePickups(m);
  cleanupEnemies(m);
  checkWave(m);
  checkFail(m);
  finishMaze(m);
}

export function step(m) {
  m.events = [];
  m.tick += 1;
  if (m.labyrinth) {
    stepMaze(m);
    return;
  }
  if (m.hitstop > 0) {
    m.hitstop -= 1;
    decayShake(m);
    return;
  }
  driveCpu(m);

  if (m.phase === "intro") {
    m.phaseT += 1;
    for (const p of m.players) updatePlayer(m, p);
    separateFighters(m);
    if (m.phaseT >= 70) {
      if (!m.versus) {
        m.wave = 0;
        spawnWave(m);
        m.events.push({ kind: "wave", n: 1, of: m.map.waves.length });
      }
      m.phase = "fight";
      m.phaseT = 0;
    }
    finalize(m);
    return;
  }

  if (m.phase === "breath") {
    m.phaseT += 1;
    for (const p of m.players) updatePlayer(m, p);
    if (m.phaseT >= 42) {
      m.wave += 1;
      spawnWave(m);
      m.phase = "fight";
      m.phaseT = 0;
      m.events.push({ kind: "wave", n: m.wave + 1, of: m.map.waves.length });
    }
    finalize(m);
    return;
  }

  if (m.phase === "allout") {
    m.phaseT += 1;
    for (const p of m.players) {
      if (!p.ko) integrate(m, p, false);
    }
    for (const e of m.enemies) integrate(m, e, false);
    if (m.phaseT >= 38) m.phase = "fight";
    cleanupEnemies(m);
    if (m.phase === "fight") {
      checkWave(m);
      checkFail(m);
    }
    finalize(m);
    return;
  }

  if (m.phase === "clear" || m.phase === "fail") {
    m.phaseT += 1;
    finalize(m);
    return;
  }

  for (const p of m.players) updatePlayer(m, p);
  separateFighters(m);
  if (m.phase === "allout") {
    finalize(m);
    return;
  }
  for (const e of m.enemies) updateEnemy(m, e);
  separateEnemies(m.enemies);
  updateProjectiles(m);
  updatePickups(m);
  cleanupEnemies(m);
  checkWave(m);
  checkFail(m);
  finalize(m);
}

function pubPlayer(p) {
  return {
    id: p.id,
    name: p.name,
    charId: p.charId,
    alt: !!p.alt,
    x: r1(p.x),
    z: r1(p.z),
    y: r1(p.y),
    facing: p.facing,
    hp: Math.max(0, Math.ceil(p.hp)),
    maxHp: p.maxHp,
    sp: Math.max(0, Math.floor(p.sp)),
    maxSp: p.maxSp,
    state: p.state,
    anim: p.anim,
    ko: !!p.ko,
    blink: p.invuln > 0,
    flash: p.flash > 0,
    combo: p.combo,
    guarding: !!p.guarding,
    skill: p.skill,
    aimX: r1(p.aimX || p.x + 48),
    aimZ: r1(p.aimZ || p.z),
  };
}

export function snapshot(m) {
  return {
    mapId: m.mapId,
    tick: m.tick,
    cam: r1(m.cam),
    shake: r1(m.shake),
    phase: m.phase,
    phaseT: m.phaseT,
    wave: m.wave,
    waveCount: m.map.waves.length,
    gauge: Math.floor(m.gauge),
    score: m.score,
    versus: !!m.versus,
    labyrinth: !!m.labyrinth,
    camX: r1(m.camX || 0),
    camZ: r1(m.camZ || 0),
    winnerId: m.winnerId || "",
    paused: !!m.paused,
    players: m.players.map(pubPlayer),
    enemies: m.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      variant: e.variant,
      skin: e.skin,
      name: e.name,
      boss: e.kind === "boss",
      x: r1(e.x),
      z: r1(e.z),
      y: r1(e.y),
      facing: e.facing,
      hp: Math.max(0, Math.ceil(e.hp)),
      maxHp: e.maxHp,
      state: e.state,
      anim: e.anim,
      flash: e.flash > 0,
    })),
    projectiles: m.projectiles.map((pr) => ({
      id: pr.id,
      kind: pr.kind,
      x: r1(pr.x),
      z: r1(pr.z),
      y: r1(pr.y || 0),
      vx: pr.vx,
      vz: pr.vz || 0,
      color: pr.color || "",
      facing: (pr.vx || 0) >= 0 ? 1 : -1,
    })),
    pickups: m.pickups.map((pk) => ({
      id: pk.id,
      kind: pk.kind,
      x: r1(pk.x),
      z: r1(pk.z),
      life: pk.life,
    })),
    events: m.events,
    stats: { ...m.stats, grade: m.stats.grade || (m.graded ? computeGrade(m) : "") },
  };
}
