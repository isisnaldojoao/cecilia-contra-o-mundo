import { CHARACTERS } from "./content.js";

const POSES = ["idle", "walkA", "walkB", "punch", "kick", "jump", "guard", "cast", "hurt", "ko", "dash", "hero"];
const SW = 64;
const SH = 64;

function toCanvas(buf, w, h, pal) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < buf.length; i += 1) {
    const col = pal[buf[i]];
    if (!col) continue;
    const o = i * 4;
    img.data[o] = col[0];
    img.data[o + 1] = col[1];
    img.data[o + 2] = col[2];
    img.data[o + 3] = col[3];
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function silhouette(src) {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function outline(buf, w, h) {
  const copy = buf.slice();
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (copy[y * w + x]) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (copy[ny * w + nx]) {
          buf[y * w + x] = 1;
          break;
        }
      }
    }
  }
}

function stamp(buf, w, h) {
  const S = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (c && x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = c;
  };
  const R = (x, y, rw, rh, c) => {
    for (let yy = 0; yy < rh; yy += 1) {
      for (let xx = 0; xx < rw; xx += 1) S(x + xx, y + yy, c);
    }
  };
  const disk = (cx, cy, rx, ry, c) => {
    for (let y = -ry; y <= ry; y += 1) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      if (span > 0) R(cx - span, cy + y, span * 2 + 1, 1, c);
    }
  };
  return { S, R, disk };
}

function paletteOf(look) {
  const c = (rgb) => [...rgb, 255];
  return [
    null,
    [18, 14, 22, 255],
    c(look.body),
    c(look.eye),
    [255, 255, 255, 255],
  ];
}

function eyes(S, disk, cx, cy, shut) {
  if (shut) {
    disk(cx - 6, cy, 3, 1, 3);
    disk(cx + 6, cy, 3, 1, 3);
    return;
  }
  disk(cx - 6, cy - 1, 3, 4, 3);
  disk(cx + 6, cy - 1, 3, 4, 3);
  S(cx - 7, cy - 3, 4);
  S(cx + 5, cy - 3, 4);
}

function paintSlime(buf, w, h, pose) {
  const { S, disk } = stamp(buf, w, h);
  if (pose === "ko") {
    disk(32, 48, 20, 8, 2);
    eyes(S, disk, 32, 46, true);
    return;
  }

  const jump = pose === "jump" ? -8 : pose === "walkA" || pose === "dash" ? -2 : 0;
  const lean = pose === "punch" || pose === "kick" ? 3 : pose === "hurt" ? -2 : 0;
  const squash = pose === "hurt" || pose === "guard" ? 3 : pose === "jump" ? -2 : 0;
  const cx = 32 + lean;
  const cy = 34 + jump + (squash > 0 ? 2 : 0);
  const rx = 18 + squash;
  const ry = Math.max(8, 17 - Math.round(squash / 2));

  disk(cx, cy, rx, ry, 2);
  eyes(S, disk, cx, cy - 1, pose === "hurt");
}

function paintPickup(kind) {
  const w = 16;
  const h = 16;
  const buf = new Uint8Array(w * h);
  const pal = [null, [40, 24, 32, 255], [255, 160, 196, 255], [255, 220, 232, 255], [255, 90, 130, 255]];
  const { R, disk } = stamp(buf, w, h);
  disk(8, 9, 6, 5, kind === "hp" ? 2 : 4);
  disk(6, 7, 2, 2, 3);
  R(5, 8, 2, 2, 1);
  outline(buf, w, h);
  return toCanvas(buf, w, h, pal);
}

function bake(painter, pal) {
  const set = {};
  for (const pose of POSES) {
    const buf = new Uint8Array(SW * SH);
    painter(buf, SW, SH, pose);
    outline(buf, SW, SH);
    const canvas = toCanvas(buf, SW, SH, pal);
    set[pose] = canvas;
    set[pose + "White"] = silhouette(canvas);
  }
  return set;
}

export const AX = 32;
export const AY = 54;

export function createGfx() {
  const gfx = {};
  for (const ch of Object.values(CHARACTERS)) {
    gfx[ch.id] = bake((buf, w, h, pose) => paintSlime(buf, w, h, pose), paletteOf(ch.look));
    gfx[`${ch.id}Alt`] = gfx[ch.id];
  }
  gfx.sombra = gfx.joao;
  gfx.sombraBoss = gfx.joao;
  gfx.capanga = gfx.luma || gfx.cecilia;
  gfx.capangaB = gfx.cecilia;
  gfx.bossMetro = gfx.joao;
  gfx.bossCalcada = gfx.joao;
  gfx.bossBeco = gfx.joao;
  gfx.pickupHp = paintPickup("hp");
  gfx.pickupSp = paintPickup("sp");
  return gfx;
}

export function spriteSet(gfx, ent) {
  if (!ent) return gfx.cecilia;
  if (ent.charId) return gfx[ent.charId] || gfx.cecilia;
  if (ent.kind === "sombra" || ent.kind === "boss") return gfx.joao;
  return gfx.luma || gfx.cecilia;
}
