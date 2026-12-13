import { getCharacter, MAPS, TILE, VIEW_H, VIEW_W } from "./content.js";
import { AX, AY, spriteSet } from "./sprites.js";

const FEET0 = 168;

const fx = [];
const smooth = new Map();
let lastTick = -1;

const revealed = new Set();
let fogMap = "";
let liveCam = { x: 0, z: 0, ready: false };
let reticle = { x: 320, y: 166, on: false };
const SIGHT = 118;

export function resetFx() {
  fx.length = 0;
  smooth.clear();
  lastTick = -1;
  revealed.clear();
  fogMap = "";
  liveCam = { x: 0, z: 0, ready: false };
}

export function setReticle(x, y, on) {
  reticle = { x, y, on: !!on };
}

export function mazeCamera() {
  return { x: liveCam.x, z: liveCam.z };
}

function project(ent, cam) {
  const z = ent.z || 0;
  const y = ent.y || 0;
  return {
    x: ent.x - cam,
    y: FEET0 + z * 0.78 - y,
    shadowY: FEET0 + z * 0.78,
  };
}

function ghost(ent) {
  let g = smooth.get(ent.id);
  if (!g) {
    g = { x: ent.x, z: ent.z, y: ent.y || 0 };
    smooth.set(ent.id, g);
    return ent;
  }
  const k = 0.5;
  if (Math.abs(g.x - ent.x) > 90) g.x = ent.x;
  else g.x += (ent.x - g.x) * k;
  g.z += ((ent.z || 0) - g.z) * k;
  g.y += ((ent.y || 0) - g.y) * k;
  return { ...ent, x: g.x, z: g.z, y: g.y };
}

function wordFor(e, tick) {
  const words = ["PÁ!", "TÁ!", "ZÁS!", "BLAM!", "TUM!"];
  const n = Math.abs(Math.round((e.x || 0) * 3 + tick));
  return words[n % words.length];
}

export function noteEvents(state) {
  if (!state || state.tick === lastTick) return;
  lastTick = state.tick;
  for (const e of state.events || []) {
    if (e.kind === "hit") {
      fx.push({
        type: "text",
        x: e.x,
        z: e.z,
        lift: (e.y || 0) + 36,
        text: e.launch ? "AR!" : wordFor(e, state.tick),
        life: 32,
        max: 32,
        color: e.launch ? "#ffe14a" : "#fffaf0",
        size: e.launch ? 18 : 15,
      });
      for (let i = 0; i < 6; i += 1) {
        fx.push({
          type: "spark",
          x: e.x + (Math.random() - 0.5) * 16,
          z: e.z,
          lift: 20 + Math.random() * 10,
          vx: (Math.random() - 0.5) * 2.4,
          vy: -1.2 - Math.random(),
          life: 14 + Math.random() * 8,
          color: e.launch ? "#ffe14a" : "#fff",
        });
      }
    } else if (e.kind === "sync") {
      fx.push({
        type: "text",
        x: e.x,
        z: e.z,
        lift: 48,
        text: "JUNTOS!",
        life: 36,
        max: 36,
        color: "#7ad7ff",
        size: 16,
      });
    } else if (e.kind === "persona") {
      fx.push({
        type: "text",
        x: e.x,
        z: e.z,
        lift: 58,
        text: e.name,
        life: 40,
        max: 40,
        color: e.who === "cecilia" ? "#7ee7ff" : "#ffe14a",
        size: 16,
      });
      fx.push({ type: "aura", x: e.x, z: e.z, who: e.who, life: 26, max: 26, facing: e.facing || 1 });
    } else if (e.kind === "phit") {
      fx.push({
        type: "text",
        x: e.x,
        z: e.z,
        lift: 30,
        text: e.guard ? "BLOQ" : `-${e.dmg}`,
        life: 24,
        max: 24,
        color: e.guard ? "#9ad0ff" : "#ff6a62",
        size: 13,
      });
    } else if (e.kind === "revive") {
      fx.push({
        type: "text",
        x: e.x,
        z: e.z,
        lift: 40,
        text: "DE PÉ!",
        life: 30,
        max: 30,
        color: "#b6ff8a",
        size: 14,
      });
    }
  }
}

function tickFx() {
  for (const p of fx) {
    p.life -= 1;
    if (p.type === "spark") {
      p.x += p.vx;
      p.lift += p.vy;
      p.vy += 0.08;
    } else if (p.type === "text") p.lift += 0.45;
  }
  for (let i = fx.length - 1; i >= 0; i -= 1) if (fx[i].life <= 0) fx.splice(i, 1);
}

function mapById(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

function worldLoop(cam, step, pad, draw) {
  const start = Math.floor((cam - pad) / step) * step;
  for (let wx = start; wx < cam + VIEW_W + pad; wx += step) draw(wx - cam, wx);
}

export function drawWorld(ctx, mapId, cam, now) {
  if (mapId === "calcada") drawSnowStreet(ctx, cam, now);
  else if (mapId === "beco") drawAlley(ctx, cam, now);
  else if (mapId === "tabuleiro") drawTower(ctx, cam, now);
  else drawMetro(ctx, cam, now);
}

function drawMetro(ctx, cam, now) {
  ctx.fillStyle = "#8fd0c8";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#6ea89e";
  ctx.fillRect(0, 0, VIEW_W, 36);
  for (let x = 8; x < VIEW_W; x += 46) {
    ctx.fillStyle = x % 92 === 8 ? "#f2e2a8" : "#d7efe8";
    ctx.fillRect(x, 8, 18, 6);
  }
  ctx.fillStyle = "#e7f3ee";
  ctx.fillRect(0, 36, VIEW_W, 122);

  worldLoop(cam, 168, 20, (sx) => {
    ctx.fillStyle = "#12343c";
    ctx.fillRect(sx + 16, 48, 128, 68);
    ctx.fillStyle = "#3ec6d4";
    ctx.fillRect(sx + 22, 54, 116, 56);
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    const slide = (now / 18 + sx) % 70;
    ctx.fillRect(sx + 28 + slide, 58, 18, 46);
    ctx.fillStyle = "#d7f7fb";
    ctx.fillRect(sx + 22, 54, 116, 8);
    ctx.fillStyle = "#f4efe4";
    ctx.fillRect(sx + 24, 112, 112, 8);
    ctx.fillStyle = "#d23b3b";
    ctx.fillRect(sx + 24, 120, 112, 28);
    ctx.fillStyle = "#a61f28";
    ctx.fillRect(sx + 24, 140, 112, 8);
    ctx.fillStyle = "#8d1b24";
    for (let i = 0; i < 4; i += 1) ctx.fillRect(sx + 32 + i * 26, 122, 4, 24);
  });

  worldLoop(cam, 168, 20, (sx, wx) => {
    const ads = [
      ["#f0c84a", "LUMA"],
      ["#7ad0ff", "CAFÉ"],
      ["#ff8d7a", "RUA"],
    ];
    const ad = ads[Math.abs(Math.floor(wx / 168)) % ads.length];
    ctx.fillStyle = "#1b1b1b";
    ctx.fillRect(sx + 146, 62, 36, 22);
    ctx.fillStyle = ad[0];
    ctx.fillRect(sx + 148, 64, 32, 18);
    ctx.fillStyle = "#1b1b1b";
    ctx.font = '700 8px "Nunito", monospace';
    ctx.textAlign = "center";
    ctx.fillText(ad[1], sx + 164, 76);
  });

  ctx.fillStyle = "#d7b27a";
  ctx.fillRect(0, 156, VIEW_W, VIEW_H - 156);
  worldLoop(cam, 24, 8, (sx, wx) => {
    ctx.fillStyle = Math.floor(wx / 24) % 2 === 0 ? "#e4c48a" : "#c79a62";
    ctx.fillRect(sx, 168, 24, 90);
  });
  ctx.fillStyle = "#f2d48a";
  ctx.fillRect(0, 156, VIEW_W, 4);
  ctx.fillStyle = "#8d6840";
  ctx.fillRect(0, 252, VIEW_W, 18);

  worldLoop(cam, 210, 10, (sx) => {
    ctx.fillStyle = "#d5e2dc";
    ctx.fillRect(sx + 8, 36, 6, 150);
    ctx.fillStyle = "#edf4f0";
    ctx.fillRect(sx + 9, 36, 2, 150);
    ctx.fillStyle = "#c5d4ce";
    for (let i = 0; i < 5; i += 1) ctx.fillRect(sx + 20 + i * 14, 44, 8, 3);
  });

  ctx.fillStyle = "rgba(255,255,255,0.15)";
  const flicker = 0.5 + Math.sin(now / 200) * 0.5;
  ctx.globalAlpha = 0.15 + flicker * 0.1;
  ctx.fillRect(0, 36, VIEW_W, 80);
  ctx.globalAlpha = 1;
}

function drawSnowStreet(ctx, cam, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, 180);
  sky.addColorStop(0, "#141c4a");
  sky.addColorStop(1, "#3a4d88");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#f4f7ff";
  ctx.beginPath();
  ctx.arc(400, 42, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3a4d88";
  ctx.beginPath();
  ctx.arc(406, 40, 13, 0, Math.PI * 2);
  ctx.fill();

  worldLoop(cam, 280, 40, (sx, wx) => {
    ctx.fillStyle = "#2a2038";
    ctx.fillRect(sx, 78, 250, 100);
    ctx.fillStyle = "#3a2c4c";
    for (let y = 86; y < 170; y += 8) ctx.fillRect(sx, y, 250, 2);
    for (let col = 0; col < 4; col += 1) {
      for (let row = 0; row < 3; row += 1) {
        const lit = (Math.floor(wx / 40) + col + row) % 3 !== 0;
        ctx.fillStyle = lit ? "#ffd27a" : "#1a1830";
        ctx.fillRect(sx + 18 + col * 58, 92 + row * 24, 22, 16);
      }
    }
    if (Math.floor(wx / 280) % 2 === 0) {
      ctx.fillStyle = "#1a1424";
      ctx.fillRect(sx + 96, 96, 52, 82);
      ctx.fillStyle = "#f0c14a";
      ctx.fillRect(sx + 102, 104, 40, 74);
      ctx.fillStyle = "#6a4018";
      ctx.fillRect(sx + 120, 104, 4, 74);
      ctx.fillStyle = "#1a1424";
      ctx.font = '700 18px "Nunito", monospace';
      ctx.textAlign = "center";
      ctx.fillText("25", sx + 122, 142);
    }
  });

  worldLoop(cam, 220, 30, (sx) => {
    ctx.fillStyle = "#1a1428";
    ctx.fillRect(sx + 20, 96, 8, 74);
    ctx.fillRect(sx + 4, 108, 36, 3);
    ctx.fillRect(sx + 8, 124, 30, 3);
    ctx.fillRect(sx + 12, 140, 22, 3);
  });

  ctx.fillStyle = "#b9dbe8";
  ctx.fillRect(0, 168, VIEW_W, VIEW_H - 168);
  ctx.fillStyle = "#e9f7ff";
  ctx.fillRect(0, 168, VIEW_W, 10);
  worldLoop(cam, 90, 10, (sx, wx) => {
    ctx.fillStyle = "#f7fdff";
    ctx.beginPath();
    ctx.ellipse(sx + 30, 188, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (Math.floor(wx / 90) % 2 === 0) {
      ctx.fillStyle = "#d0ecf6";
      ctx.beginPath();
      ctx.ellipse(sx + 70, 210, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.fillStyle = "#7f93a4";
  worldLoop(cam, 36, 4, (sx) => {
    ctx.fillRect(sx, 176, 3, 10);
  });

  worldLoop(cam, 260, 10, (sx) => {
    ctx.fillStyle = "#2c3148";
    ctx.fillRect(sx + 180, 150, 6, 40);
    ctx.fillStyle = "#f2e2a0";
    ctx.beginPath();
    ctx.arc(sx + 183, 148, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 220, 140, 0.18)";
    ctx.beginPath();
    ctx.arc(sx + 183, 156, 28, 0, Math.PI * 2);
    ctx.fill();
  });
  drawSnow(ctx, now);
}

function drawAlley(ctx, cam, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, 160);
  sky.addColorStop(0, "#101426");
  sky.addColorStop(1, "#24304e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#1c2438";
  ctx.fillRect(0, 40, VIEW_W, 130);

  worldLoop(cam, 200, 20, (sx, wx) => {
    ctx.fillStyle = "#6b4a32";
    ctx.fillRect(sx, 86, 180, 8);
    for (let i = 0; i < 8; i += 1) ctx.fillRect(sx + i * 22, 70, 6, 70);
    ctx.fillStyle = "#4e3424";
    ctx.fillRect(sx, 118, 180, 6);
    if (Math.floor(wx / 200) % 2 === 0) {
      ctx.fillStyle = "#c4a06a";
      ctx.fillRect(sx + 40, 124, 36, 28);
      ctx.fillStyle = "#8d7048";
      ctx.fillRect(sx + 40, 124, 36, 6);
      ctx.fillStyle = "#2a3144";
      ctx.fillRect(sx + 130, 96, 28, 22);
      ctx.fillStyle = "#ffd58a";
      ctx.fillRect(sx + 133, 99, 22, 16);
      ctx.fillStyle = "#d8d0c4";
      ctx.fillRect(sx + 148, 104, 8, 6);
      ctx.fillRect(sx + 146, 102, 3, 3);
    } else {
      ctx.fillStyle = "#2f6b4f";
      ctx.fillRect(sx + 70, 120, 40, 32);
      ctx.fillStyle = "#1d4332";
      ctx.fillRect(sx + 74, 124, 32, 8);
    }
  });

  ctx.fillStyle = "#c5e4f2";
  ctx.fillRect(0, 164, VIEW_W, VIEW_H - 164);
  ctx.fillStyle = "#edf8ff";
  ctx.fillRect(0, 164, VIEW_W, 8);
  worldLoop(cam, 70, 8, (sx) => {
    ctx.fillStyle = "#f4fbff";
    ctx.beginPath();
    ctx.ellipse(sx + 20, 196, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#8aa0ae";
  ctx.fillRect(0, 248, VIEW_W, 22);
  drawSnow(ctx, now * 0.8);
}

function drawTower(ctx, cam, now) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, "#071428");
  bg.addColorStop(0.5, "#0c2a52");
  bg.addColorStop(1, "#071018");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  worldLoop(cam, 80, 10, (sx, wx) => {
    ctx.fillStyle = Math.floor(wx / 80) % 2 === 0 ? "#0e3c6c" : "#0a2c50";
    ctx.fillRect(sx, 28, 76, 140);
    ctx.strokeStyle = "#1d5e96";
    ctx.strokeRect(sx + 8, 40, 60, 110);
  });

  for (let row = 0; row < 7; row += 1) {
    const y = 250 - row * 14;
    const h = 14;
    worldLoop(cam, 22, 4, (sx, wx) => {
      const dark = (Math.floor(wx / 22) + row) % 2 === 0;
      ctx.fillStyle = dark ? "#102838" : "#d5ebe4";
      ctx.fillRect(sx, y, 23, h + 1);
    });
  }

  worldLoop(cam, 150, 20, (sx) => {
    ctx.strokeStyle = "#9aafbe";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + 40, 0);
    ctx.lineTo(sx + 40, 150);
    ctx.stroke();
    for (let y = 8; y < 140; y += 10) {
      ctx.strokeRect(sx + 34, y, 12, 7);
    }
  });

  const cubeX = 640 - (cam % 900);
  const bob = Math.sin(now / 280) * 8;
  drawCube(ctx, cubeX, 78 + bob, 22);
  const cube2 = 1100 - (cam % 900);
  drawCube(ctx, cube2, 96 - bob, 14);

  ctx.fillStyle = "rgba(40, 170, 255, 0.18)";
  for (let i = 0; i < 5; i += 1) {
    const x = (i * 96 + now / 20) % VIEW_W;
    ctx.beginPath();
    ctx.ellipse(x, 150 + Math.sin(now / 200 + i) * 6, 10, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCube(ctx, x, y, s) {
  ctx.fillStyle = "#6d4de0";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + s, y + s * 0.55);
  ctx.lineTo(x, y + s * 1.1);
  ctx.lineTo(x - s, y + s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b9a6ff";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + s, y - s * 0.7);
  ctx.lineTo(x, y - s * 0.15);
  ctx.lineTo(x - s, y - s * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#3c2a88";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + s, y - s * 0.7);
  ctx.lineTo(x + s, y + s * 0.55);
  ctx.lineTo(x, y + s * 1.1);
  ctx.closePath();
  ctx.fill();
}

function drawSnow(ctx, now) {
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 48; i += 1) {
    const x = (i * 73 + now * (0.35 + (i % 5) * 0.08)) % (VIEW_W + 8) - 4;
    const y = (i * 41 + now * (0.55 + (i % 3) * 0.15)) % (VIEW_H + 8) - 4;
    ctx.fillRect(x, y, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }
}

function inkText(ctx, text, x, y, size, fill, stroke = "#140c08", weight = 700) {
  ctx.font = `${weight} ${size}px "Lilita One", "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size / 6);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.textBaseline = "alphabetic";
}

function drawShadow(ctx, x, y, jump, tint) {
  const s = Math.max(0.35, 1 - jump / 90);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.38);
  ctx.fillStyle = tint || "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 14 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSprite(ctx, set, anim, x, y, facing, scale, white) {
  const key = white ? `${anim}White` : anim;
  const spr = (set && (set[key] || set[white ? "idleWhite" : "idle"])) || null;
  if (!spr) return;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale((facing < 0 ? -1 : 1) * scale, scale);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spr, -AX, -AY);
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = "#140c08";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(w, w * frac)), h);
}

function uiText(ctx, text, x, y, size, fill, align = "left") {
  ctx.font = `700 ${size}px "Lilita One", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, size / 8);
  ctx.strokeStyle = "#062044";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.textBaseline = "alphabetic";
}

function drawPersonaFlame(ctx, x, y, now, surge) {
  const n = surge ? 10 : 6;
  ctx.save();
  for (let i = 0; i < n; i += 1) {
    const t = (now / 90 + i * 0.65) % 5;
    const px = x - 8 + Math.sin(now / 140 + i * 1.3) * (surge ? 14 : 9);
    const py = y - 16 - t * (surge ? 8 : 5);
    ctx.globalAlpha = 0.25 + (1 - t / 5) * 0.55;
    ctx.fillStyle = i % 2 === 0 ? "#7ee7ff" : "#1a6bff";
    ctx.fillRect(px, py, surge ? 4 : 3, surge ? 7 : 5);
  }
  ctx.restore();
}

function drawDarkHour() {}

function lifeColor(id) {
  if (id === "joao") return "#4cc43a";
  if (id === "luma") return "#2ec8d0";
  return "#ff6ea8";
}

function drawLife(ctx, gfx, p, x, alignLeft) {
  const w = 176;
  const left = alignLeft ? x : x - w;
  const tone = lifeColor(p.charId);
  ctx.fillStyle = "#0e1420";
  ctx.beginPath();
  ctx.roundRect(left, 6, w, 36, 10);
  ctx.fill();
  ctx.strokeStyle = "#2f6bff";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.roundRect(alignLeft ? left : left + w - 6, 6, 6, 36, alignLeft ? [10, 0, 0, 10] : [0, 10, 10, 0]);
  ctx.fill();
  drawBall(ctx, alignLeft ? left + 22 : left + w - 22, 24, p.charId, 10, 0);
  const barX = alignLeft ? left + 34 : left + 8;
  ctx.fillStyle = "#f4f7fb";
  ctx.font = '700 9px "Nunito", monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(String(p.name || "").slice(0, 12), barX, 17);
  bar(ctx, barX, 21, 104, 6, p.maxHp ? p.hp / p.maxHp : 0, p.ko ? "#9aa8be" : tone, "#1a2744");
  bar(ctx, barX, 29, 70, 3, p.maxSp ? p.sp / p.maxSp : 0, "#7eb6ff", "#1a2744");
}

function drawParty(ctx, gfx, players, localId) {
  players.forEach((p, i) => {
    const y = 6 + i * 58;
    const x = 328;
    const local = p.id === localId;
    ctx.fillStyle = "rgba(5, 16, 40, 0.88)";
    ctx.beginPath();
    ctx.moveTo(x + 12, y);
    ctx.lineTo(x + 150, y);
    ctx.lineTo(x + 150, y + 52);
    ctx.lineTo(x, y + 52);
    ctx.lineTo(x, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = local ? "#7ad7ff" : "#1a4d88";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = p.charId === "cecilia" ? "#1aa2ff" : "#ff8a14";
    ctx.beginPath();
    ctx.moveTo(x + 150, y);
    ctx.lineTo(x + 150, y + 16);
    ctx.lineTo(x + 134, y);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 4, y + 6, 28, 40);
    ctx.clip();
    const set = spriteSet(gfx, p);
    const face = set.hero || set.idle;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(face, 8, 0, 32, 34, x + 2, y + 4, 32, 42);
    ctx.restore();

    ctx.fillStyle = "#fff";
    ctx.font = '700 8px "Nunito", monospace';
    ctx.textAlign = "left";
    ctx.fillText(p.name.slice(0, 8), x + 36, y + 14);
    if (local) {
      ctx.fillStyle = "#7ad7ff";
      ctx.fillText("VOCÊ", x + 108, y + 14);
    }
    const hpColor = p.hp < p.maxHp * 0.35 ? "#ff4d4d" : "#f2d34a";
    bar(ctx, x + 36, y + 20, 72, 6, p.hp / p.maxHp, hpColor, "#241c08");
    bar(ctx, x + 36, y + 32, 72, 5, p.sp / p.maxSp, "#3ec6ff", "#0c2438");
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff";
    ctx.font = '700 10px "Nunito", monospace';
    ctx.fillText(String(p.hp).padStart(3, "0"), x + 146, y + 27);
    ctx.fillStyle = "#9adfff";
    ctx.font = '700 8px "Nunito", monospace';
    ctx.fillText(String(p.sp).padStart(3, "0"), x + 146, y + 44);
    if (p.ko) {
      ctx.fillStyle = "rgba(4, 8, 20, 0.55)";
      ctx.fillRect(x, y, 150, 52);
      uiText(ctx, "CAIU", x + 75, y + 28, 14, "#ffb0a8", "center");
    }
  });
}

function drawTargetBanner(ctx, text, sub) {
  ctx.fillStyle = "#d10f18";
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(210, 4);
  ctx.lineTo(192, 28);
  ctx.lineTo(0, 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = '700 13px "Lilita One", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 10, 16);
  ctx.textBaseline = "alphabetic";
  if (sub) {
    bar(ctx, 8, 32, 120, 4, sub.frac, "#ffd0d0", "#4a1010");
  }
}

function drawCommand(ctx, state) {
  ctx.save();
  ctx.strokeStyle = "#1490ff";
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(8, 292, 108, Math.PI * 1.16, Math.PI * 1.58);
  ctx.stroke();
  ctx.strokeStyle = "#f4fbff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(8, 292, 96, Math.PI * 1.2, Math.PI * 1.54);
  ctx.stroke();
  ctx.save();
  ctx.translate(18, 198);
  ctx.rotate(-1.15);
  ctx.fillStyle = "#fff";
  ctx.font = '700 12px "Lilita One", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("COMANDO", 0, 0);
  ctx.restore();

  const full = state.gauge >= 100 && Math.floor(state.tick / 4) % 2 === 0;
  uiText(ctx, "L  PERSONA", 70, 186, 11, "#d8f4ff");
  uiText(ctx, full ? "F  ATAQUE TOTAL" : "F  TOTAL", 70, 204, 11, state.gauge >= 100 ? "#ffe14a" : "#d8f4ff");
  uiText(ctx, "J  ATACAR", 78, 228, 18, "#ffffff");
  uiText(ctx, "K  DEFESA", 70, 250, 12, "#ffffff");
  ctx.restore();

  bar(ctx, 70, 166, 90, 5, state.gauge / 100, state.gauge >= 100 ? "#ffe14a" : "#ff8a14", "#1a1208");
}

function drawCommands(ctx, state) {
  const y = VIEW_H - 28;
  ctx.fillStyle = "#070b12";
  ctx.fillRect(0, y, VIEW_W, VIEW_H - y);
  ctx.fillStyle = "#2f6bff";
  ctx.fillRect(0, y, VIEW_W, 3);
  const items = [
    ["J", "tiro"],
    ["K", "defesa"],
    ["L", "especial"],
    ["E", "impulso"],
    ["R", "pulso"],
    ["Shift", "correr"],
    ["Espaço", "esquiva"],
    ["F", "total"],
  ];
  ctx.font = '700 11px "Nunito", sans-serif';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let x = 8;
  const mid = y + (VIEW_H - y) / 2 + 1;
  for (const [key, label] of items) {
    const hot = key === "F" && state.gauge >= 100;
    const chip = hot ? "#f4f7fb" : "#2f6bff";
    const kw = ctx.measureText(key).width;
    ctx.fillStyle = chip;
    ctx.fillRect(x - 2, mid - 8, kw + 6, 16);
    ctx.fillStyle = hot ? "#0b1d4a" : "#f4f7fb";
    ctx.fillText(key, x, mid);
    x += kw + 8;
    ctx.fillStyle = "#f4f7fb";
    ctx.fillText(label, x, mid);
    x += ctx.measureText(label).width + 12;
  }
}

function drawHud(ctx, state, gfx) {
  const players = [...(state.players || [])].sort((a, b) => a.x - b.x);
  if (players[0]) drawLife(ctx, gfx, players[0], 8, true);
  if (players[1]) drawLife(ctx, gfx, players[1], VIEW_W - 8, false);
  const best = (state.players || []).reduce((n, p) => Math.max(n, p.combo || 0), 0);
  if (best >= 2) uiText(ctx, `${best} HITS`, VIEW_W / 2, 52, 16, "#f4f7fb", "center");
  drawCommands(ctx, state);
}

function drawPhase(ctx, state, now) {
  const map = mapById(state.mapId);
  if (state.phase === "intro") {
    const boxW = 520;
    const boxX = Math.round((VIEW_W - boxW) / 2);
    ctx.fillStyle = "rgba(7, 11, 18, 0.92)";
    ctx.fillRect(boxX, 96, boxW, 72);
    ctx.fillStyle = "#2f6bff";
    ctx.fillRect(boxX, 96, boxW, 4);
    const lineup = [...(state.players || [])].sort((a, b) => a.x - b.x);
    const leftName = (lineup[0]?.name || "Bola").split(" ")[0].toUpperCase();
    const rightName = lineup[1] ? lineup[1].name.split(" ")[0].toUpperCase() : "";
    if (lineup.length > 1) {
      inkText(ctx, leftName, boxX + 110, 124, 16, "#f4f7fb", "#0b1d4a");
      inkText(ctx, state.versus ? "VS" : "E", VIEW_W / 2, 124, 18, "#7eb6ff", "#0b1d4a");
      inkText(ctx, rightName, boxX + boxW - 110, 124, 16, "#f4f7fb", "#0b1d4a");
    } else {
      inkText(ctx, leftName, VIEW_W / 2, 124, 18, "#f4f7fb", "#0b1d4a");
    }
    uiText(ctx, map.name, VIEW_W / 2, 152, 14, "#dbe7ff", "center");
  } else if (state.phase === "breath") {
    uiText(ctx, `ONDA ${state.wave + 2}`, 220, 120, 26, "#fff", "center");
  } else if (state.phase === "allout") {
    ctx.fillStyle = "rgba(8, 40, 140, 0.28)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "rgba(80, 190, 255, 0.35)";
    ctx.beginPath();
    ctx.moveTo(0, 70);
    ctx.lineTo(VIEW_W, 20);
    ctx.lineTo(VIEW_W, 78);
    ctx.lineTo(0, 150);
    ctx.fill();
    ctx.save();
    ctx.translate(230, 124);
    ctx.rotate(-0.1);
    const flash = Math.floor(now / 50) % 2 === 0;
    inkText(ctx, "ATAQUE TOTAL", 0, 0, 34, flash ? "#fff" : "#d8f4ff", "#0a3f9a");
    ctx.restore();
  } else if (state.phase === "clear") {
    const winner = (state.players || []).find((p) => p.id === state.winnerId);
    uiText(ctx, winner ? `${winner.name} venceu` : "Fim da luta", VIEW_W / 2, 78, 22, "#f4f7fb", "center");
  } else if (state.phase === "fail") {
    uiText(ctx, "Os dois caíram", VIEW_W / 2, 78, 20, "#f4f7fb", "center");
  }
  if (state.paused && state.phase !== "clear" && state.phase !== "fail") {
    ctx.fillStyle = "rgba(4, 10, 28, 0.55)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawFx(ctx, cam) {
  for (const p of fx) {
    if (p.type === "aura") {
      const pt = project(p, cam);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.who === "cecilia" ? "rgba(70, 210, 255, 0.45)" : "rgba(255, 190, 40, 0.4)";
      ctx.beginPath();
      ctx.ellipse(pt.x + (p.facing || 1) * 20, pt.shadowY, 36, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 5; i += 1) {
        ctx.fillRect(pt.x + (p.facing || 1) * (10 + i * 8), pt.y - 30 - i * 4, 4, 8);
      }
      ctx.restore();
    } else if (p.type === "spark") {
      const pt = project({ x: p.x, z: p.z, y: 0 }, cam);
      ctx.fillStyle = p.color;
      ctx.fillRect(pt.x, pt.shadowY - p.lift, 3, 3);
    } else if (p.type === "text") {
      const pt = project({ x: p.x, z: p.z, y: 0 }, cam);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / 10);
      inkText(ctx, p.text, pt.x, pt.shadowY - p.lift, p.size, p.color);
      ctx.restore();
    }
  }
}

function entityScale(ent) {
  if (ent.charId) return 2;
  return ent.boss ? 2 : 1;
}

const MAZE_THEME = {
  metro: { sand: "#ecc078", sand2: "#f0c888", out: "#d7a45c", bush: "#e0a02e", bush2: "#f6d15a", wood: "#a56b34", woodTop: "#e2b56a", crate: "#c4843c", barrel: "#8d5a2c" },
  calcada: { sand: "#f4d2a0", sand2: "#f8dcb0", out: "#e4c08a", bush: "#7cbe4e", bush2: "#b6e06a", wood: "#b07a3e", woodTop: "#e8c48a", crate: "#d0924a", barrel: "#a56b38" },
  beco: { sand: "#c9a56c", sand2: "#d2b078", out: "#b08c58", bush: "#d2a03a", bush2: "#e8c15a", wood: "#8a5a30", woodTop: "#c48a48", crate: "#b87a38", barrel: "#6e4424" },
  tabuleiro: { sand: "#d4e6a4", sand2: "#dceeb0", out: "#c0d48c", bush: "#67a83a", bush2: "#8ed25a", wood: "#9a6a34", woodTop: "#d8b06a", crate: "#c48a44", barrel: "#7a4e28" },
};

function floorColor(theme, ch) {
  if (ch === "#") return theme.wood || theme.wall;
  if (ch === "*") return theme.bush;
  if (ch === "c") return theme.crate;
  if (ch === "o") return theme.barrel;
  return (theme.sand || theme.a);
}

function frameCamera(state, localId) {
  const me = (state?.players || []).find((p) => p.id === localId) || state?.players?.[0];
  const map = mapById(state?.mapId);
  const maze = map.maze || [];
  const worldW = (maze[0]?.length || 1) * TILE;
  const worldH = (maze.length || 1) * TILE;
  const target = {
    x: me?.x ?? worldW / 2,
    z: me?.z ?? worldH / 2,
  };
  if (!liveCam.ready) liveCam = { ...target, ready: true };
  else {
    liveCam.x += (target.x - liveCam.x) * 0.16;
    liveCam.z += (target.z - liveCam.z) * 0.16;
  }
  return { x: liveCam.x, z: liveCam.z };
}

function tone(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * amt)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function mazeScreen(x, z, cam) {
  return {
    x: x - cam.x + VIEW_W / 2,
    y: z - cam.z + (VIEW_H - 28) / 2,
  };
}

function drawMazeScene(ctx, state, gfx, localId, now) {
  const map = mapById(state.mapId);
  const maze = map.maze || [];
  const theme = MAZE_THEME[state.mapId] || MAZE_THEME.metro;
  ctx.fillStyle = theme.out || theme.sand;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cam = frameCamera(state, localId);
  const me = (state.players || []).find((p) => p.id === localId) || (state.players || [])[0];
  const at = (x, z) => {
    const c = Math.floor(x / TILE);
    const r = Math.floor(z / TILE);
    return maze[r]?.[c] || "#";
  };
  const inBush = (ent) => at(ent.x, ent.z) === "*";
  const concealed = (ent) => {
    if (!ent || ent.id === me?.id || !inBush(ent)) return false;
    if (me && inBush(me) && Math.hypot(ent.x - me.x, ent.z - me.z) < TILE * 2.4) return false;
    return !me || Math.hypot(ent.x - me.x, ent.z - me.z) > 26;
  };

  for (let r = 0; r < maze.length; r += 1) {
    for (let c = 0; c < maze[r].length; c += 1) {
      const p = mazeScreen(c * TILE, r * TILE, cam);
      if (p.x < -TILE || p.y < -TILE || p.x > VIEW_W || p.y > VIEW_H) continue;
      const ch = maze[r][c];
      if (ch === "*") continue;
      const x = p.x;
      const y = p.y;
      if (ch === "#" || ch === "c" || ch === "o") {
        ctx.fillStyle = "rgba(90, 50, 20, 0.28)";
        ctx.beginPath();
        ctx.ellipse(x + TILE / 2, y + TILE - 4, TILE * 0.38, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (ch === "#") {
        ctx.fillStyle = theme.wood;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 8, TILE - 4, TILE - 14, 6);
        ctx.fill();
        ctx.fillStyle = theme.woodTop;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 6, TILE - 4, 8, 4);
        ctx.fill();
      } else if (ch === "c") {
        ctx.fillStyle = theme.crate;
        ctx.beginPath();
        ctx.roundRect(x + 6, y + 8, TILE - 12, TILE - 14, 4);
        ctx.fill();
        ctx.strokeStyle = theme.woodTop;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 10);
        ctx.lineTo(x + TILE - 8, y + TILE - 8);
        ctx.moveTo(x + TILE - 8, y + 10);
        ctx.lineTo(x + 8, y + TILE - 8);
        ctx.stroke();
      } else if (ch === "o") {
        ctx.fillStyle = theme.barrel;
        ctx.beginPath();
        ctx.ellipse(x + TILE / 2, y + TILE / 2 + 2, 10, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.woodTop;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x + TILE / 2, y + TILE / 2 + 2, 10, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.sand : theme.sand2;
        ctx.fillRect(x, y, TILE + 1, TILE + 1);
      }
    }
  }

  const paintActor = (ent, fade) => {
    const p = mazeScreen(ent.x, ent.z, cam);
    const mine = ent.id === me?.id;
    const foe = !ent.charId || ent.id !== me?.id;
    const ring = mine ? "#3ddc6a" : foe ? "#ff5a6a" : "#3aa0ff";
    const radius = ent.charId ? 16 : 13;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, radius, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawBall(ctx, p.x, p.y - (ent.y || 0) * 0.6, ballId(ent), radius, 0);
    if (ent.flash) {
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.arc(p.x, p.y - (ent.y || 0) * 0.6, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    drawPlate(ctx, p.x, p.y, ent.name, ent.hp, ent.maxHp, ring);
    ctx.restore();
  };

  const actors = [...(state.players || []), ...(state.enemies || [])].filter((ent) => ent.state !== "out" && !concealed(ent) && ent.id !== me?.id);
  actors.sort((a, b) => a.z - b.z);
  for (const ent of actors) paintActor(ent, 1);
  if (me && me.state !== "out" && !inBush(me)) paintActor(me, 1);

  for (let r = 0; r < maze.length; r += 1) {
    for (let c = 0; c < maze[r].length; c += 1) {
      if (maze[r][c] !== "*") continue;
      const p = mazeScreen(c * TILE, r * TILE, cam);
      if (p.x < -TILE || p.y < -TILE || p.x > VIEW_W || p.y > VIEW_H) continue;
      drawBush(ctx, p.x, p.y, theme, state.tick || 0, c, r);
    }
  }

  if (me && me.state !== "out" && inBush(me)) paintActor(me, 0.78);

  for (const pr of state.projectiles || []) {
    const p = mazeScreen(pr.x, pr.z, cam);
    ctx.fillStyle = lifeColor(pr.color);
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lifeColor(pr.color);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const pk of state.pickups || []) {
    const p = mazeScreen(pk.x, pk.z, cam);
    const spr = pk.kind === "sp" ? gfx.pickupSp : gfx.pickupHp;
    const bob = Math.sin(now / 160 + pk.x) * 2;
    if (spr) ctx.drawImage(spr, Math.round(p.x - 8), Math.round(p.y - 16 + bob));
  }
  drawMazeFx(ctx, cam);
}

function drawMazeFx(ctx, cam) {
  for (const p of fx) {
    const s = mazeScreen(p.x, p.z, cam);
    if (p.type === "text") {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / (p.max || 1));
      ctx.fillStyle = p.color || "#fff";
      ctx.font = `800 ${p.size || 14}px Nunito, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(p.text, s.x, s.y - (p.lift || 20));
      ctx.restore();
    } else if (p.type === "spark") {
      ctx.fillStyle = p.color || "#fff";
      ctx.beginPath();
      ctx.arc(s.x, s.y - (p.lift || 0) * 0.35, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlate(ctx, x, y, name, hp, maxHp, color) {
  const w = 62;
  const top = y - 36;
  ctx.fillStyle = "rgba(16, 18, 28, 0.9)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w, 20, 7);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "800 8px Nunito, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(name || "").slice(0, 8), x - 26, top + 7);
  ctx.textAlign = "right";
  ctx.fillStyle = color;
  ctx.fillText(String(Math.max(0, hp || 0)), x + 26, top + 7);
  ctx.fillStyle = "#241820";
  ctx.beginPath();
  ctx.roundRect(x - 26, top + 13, 52, 4, 2);
  ctx.fill();
  const frac = maxHp ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x - 26, top + 13, 52 * frac, 4, 2);
  ctx.fill();
}

function drawBush(ctx, x, y, theme, tick, c, r) {
  const tufts = [4, 11, 18, 25, 9, 22];
  for (let i = 0; i < tufts.length; i += 1) {
    const ox = tufts[i];
    const sway = Math.sin(tick * 0.09 + c * 1.4 + i + r) * 2.4;
    const tall = 16 + ((i * 5 + c + r) % 8);
    const tip = y + 4 - (i % 2) * 4;
    ctx.fillStyle = i % 2 === 0 ? theme.bush : theme.bush2;
    ctx.beginPath();
    ctx.ellipse(x + ox + sway, tip + tall * 0.45, 5.5, tall * 0.5, sway * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff6c4";
    ctx.beginPath();
    ctx.ellipse(x + ox + sway * 1.15, tip + 1, 2, 5, -0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawReticle(ctx) {
  if (!reticle.on) return;
  const x = reticle.x;
  const y = reticle.y;
  ctx.save();
  ctx.strokeStyle = "#f4f7fb";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#2f6bff";
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function ballId(ent) {
  if (ent.charId) return ent.charId;
  if (ent.kind === "sombra" || ent.kind === "boss") return "joao";
  if (ent.skin) return "cecilia";
  return "luma";
}

function drawBall(ctx, x, y, charId, radius, hop) {
  const look = getCharacter(charId).look;
  const body = `rgb(${look.body.join(",")})`;
  const eye = `rgb(${look.eye.join(",")})`;
  const yy = y - hop * 0.6;
  ctx.save();
  ctx.translate(x, yy);
  ctx.fillStyle = "rgba(8, 12, 20, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.82, radius * 0.72, radius * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.1, 0, 0, radius);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(0.22, body);
  glow.addColorStop(1, body);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.ellipse(-radius * 0.28, -radius * 0.02, radius * 0.16, radius * 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(radius * 0.28, -radius * 0.02, radius * 0.16, radius * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(-radius * 0.33, -radius * 0.1, radius * 0.05, 0, Math.PI * 2);
  ctx.arc(radius * 0.23, -radius * 0.1, radius * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderGame(ctx, state, gfx, localId, now) {
  tickFx();
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#07060b";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.labyrinth) {
    ctx.save();
    if (state.shake > 0.4) {
      ctx.translate(Math.sin(now / 18) * state.shake, Math.cos(now / 15) * state.shake * 0.55);
    }
    drawMazeScene(ctx, state, gfx, localId, now);
    ctx.restore();
    drawHud(ctx, state, gfx, localId);
    drawPhase(ctx, state, now);
    drawReticle(ctx);
    return;
  }
  ctx.save();
  if (state.shake > 0.4) {
    ctx.translate(Math.sin(now / 18) * state.shake, Math.cos(now / 15) * state.shake * 0.55);
  }
  drawWorld(ctx, state.mapId, state.cam || 0, now);

  const pieces = [];
  for (const p of state.players || []) pieces.push({ kind: "player", ent: ghost(p), sort: p.z });
  for (const e of state.enemies || []) pieces.push({ kind: "enemy", ent: ghost(e), sort: e.z });
  for (const pk of state.pickups || []) pieces.push({ kind: "pickup", ent: pk, sort: pk.z });
  for (const pr of state.projectiles || []) pieces.push({ kind: "shot", ent: pr, sort: pr.z });
  pieces.sort((a, b) => a.sort - b.sort);

  for (const piece of pieces) {
    const ent = piece.ent;
    const pt = project(ent, state.cam || 0);
    if (piece.kind === "pickup") {
      const spr = ent.kind === "sp" ? gfx.pickupSp : gfx.pickupHp;
      const bob = Math.sin(now / 160 + ent.x) * 2;
      drawShadow(ctx, pt.x, pt.shadowY, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr, Math.round(pt.x - 8), Math.round(pt.shadowY - 18 + bob));
      continue;
    }
    if (piece.kind === "shot") {
      drawShot(ctx, ent, pt, now);
      continue;
    }
    const jump = ent.y || 0;
    drawShadow(ctx, pt.x, pt.shadowY, jump, "rgba(0,0,0,0.4)");
    const scale = entityScale(ent);
    const bob = ent.kind === "sombra" || ent.variant === "tower" ? Math.sin(now / 180 + ent.x) * 3 : 0;
    const breath = ent.state === "idle" && !ent.boss ? (Math.floor(now / 220) % 2) : 0;
    const set = spriteSet(gfx, ent);
    const blink = ent.blink && state.tick % 3 === 0;
    if (!blink) {
      drawSprite(ctx, set, ent.anim || "idle", pt.x, pt.y + bob + breath, ent.facing || 1, scale, false);
    }
    if (ent.kind === "sombra" || ent.variant === "tower") {
      ctx.fillStyle = "rgba(70, 220, 160, 0.18)";
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.shadowY, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!ent.charId && ent.hp < ent.maxHp && ent.state !== "out") {
      const bw = ent.boss ? 36 : 18;
      bar(ctx, pt.x - bw / 2, pt.y - (ent.boss ? 78 : 48), bw, 3, ent.hp / ent.maxHp, "#ff5a5a", "#2a1014");
    }
    if (ent.state === "windup") {
      inkText(ctx, "!", pt.x, pt.y - (ent.boss ? 86 : 54), 12, "#ffe14a");
    }
    if (ent.guarding) {
      ctx.strokeStyle = "rgba(140, 210, 255, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x + (ent.facing || 1) * 8, pt.y - 20, 12, -1.2, 1.2);
      ctx.stroke();
    }
  }

  if (state.phase === "allout") {
    ctx.strokeStyle = "rgba(180, 230, 255, 0.4)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i += 1) {
      const y = ((now / 8 + i * 24) % (VIEW_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y - 30);
      ctx.stroke();
    }
  }

  drawFx(ctx, state.cam || 0);
  ctx.restore();
  drawDarkHour(ctx);
  drawHud(ctx, state, gfx, localId);
  drawPhase(ctx, state, now);
}

function drawShot(ctx, ent, pt) {
  if (ent.kind === "orb") {
    ctx.fillStyle = "#1a1028";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - 16, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b06bff";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y - 16, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe14a";
    ctx.fillRect(pt.x - 1, pt.y - 17, 2, 2);
    return;
  }
  const dir = ent.facing || 1;
  ctx.fillStyle = "#fff4c4";
  ctx.fillRect(pt.x - 16, pt.y - 22, 32, 8);
  ctx.fillStyle = "#ffb01a";
  ctx.fillRect(pt.x - 8 + dir * 6, pt.y - 26, 16, 16);
  ctx.fillStyle = "#fff";
  ctx.fillRect(pt.x + dir * 8, pt.y - 20, 10, 4);
}

export function renderPreview(ctx, mapId) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const map = mapById(mapId);
  const maze = map.maze || [];
  const theme = MAZE_THEME[mapId] || MAZE_THEME.metro;
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = theme.out || theme.sand || "#e7b56a";
  ctx.fillRect(0, 0, w, h);
  if (!maze.length || !maze[0].length) return;
  const tw = w / maze[0].length;
  const th = h / maze.length;
  for (let r = 0; r < maze.length; r += 1) {
    for (let c = 0; c < maze[r].length; c += 1) {
      const ch = maze[r][c];
      const x = c * tw;
      const y = r * th;
      if (ch === "#") {
        ctx.fillStyle = theme.wood;
        ctx.fillRect(x, y + th * 0.2, tw + 0.5, th * 0.65);
        ctx.fillStyle = theme.woodTop;
        ctx.fillRect(x, y + th * 0.12, tw + 0.5, th * 0.28);
      } else if (ch === "c") {
        ctx.fillStyle = theme.sand;
        ctx.fillRect(x, y, tw + 0.5, th + 0.5);
        ctx.fillStyle = theme.crate;
        ctx.fillRect(x + tw * 0.18, y + th * 0.18, tw * 0.64, th * 0.64);
      } else if (ch === "o") {
        ctx.fillStyle = theme.sand;
        ctx.fillRect(x, y, tw + 0.5, th + 0.5);
        ctx.fillStyle = theme.barrel;
        ctx.beginPath();
        ctx.ellipse(x + tw / 2, y + th / 2, tw * 0.28, th * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (ch === "*") {
        ctx.fillStyle = theme.sand2 || theme.sand;
        ctx.fillRect(x, y, tw + 0.5, th + 0.5);
        ctx.fillStyle = theme.bush2 || theme.bush;
        ctx.beginPath();
        ctx.ellipse(x + tw / 2, y + th * 0.45, tw * 0.42, th * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.sand : (theme.sand2 || theme.sand);
        ctx.fillRect(x, y, tw + 0.5, th + 0.5);
      }
      if (ch === "S" || ch === "B") {
        ctx.fillStyle = ch === "S" ? "#4cc43a" : "#ff7eb3";
        ctx.beginPath();
        ctx.arc(x + tw / 2, y + th / 2, Math.min(tw, th) * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function ghostless(gfx, charId, anim, x, z, facing) {
  return { charId, anim, x, z, y: 0, facing, alt: false, state: "idle" };
}

function drawLoose(ctx, gfx, ent, cam) {
  const pt = project(ent, cam);
  drawShadow(ctx, pt.x, pt.shadowY, 0, "rgba(0,0,0,0.4)");
  drawSprite(ctx, spriteSet(gfx, ent), ent.anim, pt.x, pt.y, ent.facing, 1, false);
}

export function renderHero(ctx, _gfx, charId, pose) {
  const canvas = ctx.canvas;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  const lift = pose === "jump" ? 10 : 0;
  drawBall(ctx, canvas.width / 2, canvas.height / 2 + 8 - lift, charId, Math.min(canvas.width, canvas.height) * 0.28, 0);
}
