export const VIEW_W = 640;
export const VIEW_H = 360;
export const TILE = 36;
export const Z_MIN = 24;
export const Z_MAX = 92;

function fighter(fields) {
  return {
    maxHp: 140,
    maxSp: 100,
    speed: 3.3,
    spCost: 28,
    cast: "shot",
    ...fields,
  };
}

export const CHARACTERS = {
  cecilia: fighter({
    id: "cecilia",
    name: "Cecilia",
    title: "Olhos rosa",
    blurb: "Bola rosa.",
    maxHp: 136,
    maxSp: 120,
    speed: 3.6,
    spCost: 30,
    cast: "wave",
    skill: "Maré",
    look: {
      body: [255, 126, 176],
      eye: [230, 40, 120],
    },
  }),
  luma: fighter({
    id: "luma",
    name: "Luma",
    title: "Olhos rosa",
    blurb: "Bola azul com olhos rosa.",
    maxHp: 128,
    speed: 3.75,
    skill: "Pulso",
    look: {
      body: [46, 204, 208],
      eye: [255, 79, 148],
    },
  }),
  joao: fighter({
    id: "joao",
    name: "João",
    title: "Verde",
    blurb: "Bola verde.",
    maxHp: 156,
    speed: 3.15,
    skill: "Estouro",
    look: {
      body: [76, 196, 58],
      eye: [36, 24, 16],
    },
  }),
};

function mazeRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMaze(seed) {
  const cols = 26;
  const rows = 18;
  const grid = Array.from({ length: rows }, () => Array(cols).fill("."));
  const rand = mazeRand(seed);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) grid[y][x] = "#";
    }
  }
  const open = (x, y) => x > 1 && y > 1 && x < cols - 2 && y < rows - 2 && grid[y][x] === ".";
  const hFence = (y, x0, x1) => {
    const hole = x0 + 1 + Math.floor(rand() * Math.max(1, x1 - x0 - 2));
    for (let x = x0; x <= x1; x += 1) {
      if (Math.abs(x - hole) <= 1 || !open(x, y)) continue;
      grid[y][x] = "#";
    }
  };
  const vFence = (x, y0, y1) => {
    const hole = y0 + 1 + Math.floor(rand() * Math.max(1, y1 - y0 - 2));
    for (let y = y0; y <= y1; y += 1) {
      if (Math.abs(y - hole) <= 1 || !open(x, y)) continue;
      grid[y][x] = "#";
    }
  };
  hFence(5, 2, 11);
  hFence(5, 14, 23);
  hFence(12, 3, 10);
  hFence(12, 15, 22);
  vFence(8, 2, 8);
  vFence(17, 6, 15);
  const pad = (x, y) => {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx <= 0 || yy <= 0 || xx >= cols - 1 || yy >= rows - 1) continue;
        grid[yy][xx] = ".";
      }
    }
  };
  pad(3, 4);
  pad(cols - 4, rows - 5);
  const stamp = (ch, n, w, h) => {
    for (let i = 0; i < n; i += 1) {
      const x = 2 + Math.floor(rand() * (cols - 4 - w));
      const y = 2 + Math.floor(rand() * (rows - 4 - h));
      let blocked = false;
      for (let dy = 0; dy < h && !blocked; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) if (grid[y + dy][x + dx] !== ".") blocked = true;
      }
      if (blocked) continue;
      for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) grid[y + dy][x + dx] = ch;
      }
    }
  };
  stamp("*", 7, 3, 2);
  stamp("*", 4, 2, 2);
  stamp("c", 6, 1, 1);
  stamp("o", 5, 1, 1);
  grid[4][3] = "S";
  grid[rows - 5][cols - 4] = "B";
  return grid.map((row) => row.join(""));
}

export const MAPS = [
  {
    id: "metro",
    name: "Arena do Canyon",
    session: "Palco 01",
    heat: 1,
    music: "metro",
    width: 2000,
    blurb: "Areia, mato e cerca. A cobertura esconde quem entra.",
    maze: buildMaze(11),
    boss: { name: "Fiscal Noturno", hp: 250, variant: "metro" },
    waves: [
      [{ kind: "capanga", n: 3 }],
      [{ kind: "capanga", n: 2 }, { kind: "sombra", n: 1 }],
      [{ kind: "capanga", n: 2 }, { kind: "boss", n: 1 }],
    ],
  },
  {
    id: "calcada",
    name: "Praia 25",
    session: "Palco 02",
    heat: 2,
    music: "snow",
    width: 2200,
    blurb: "Areia clara, arbustos e barris no meio.",
    maze: buildMaze(29),
    boss: { name: "Porteiro do 25", hp: 290, variant: "calcada" },
    waves: [
      [{ kind: "capanga", n: 4 }],
      [{ kind: "sombra", n: 2 }, { kind: "capanga", n: 2 }],
      [{ kind: "sombra", n: 1 }, { kind: "boss", n: 1 }],
    ],
  },
  {
    id: "beco",
    name: "Campo do Beco",
    session: "Palco 03",
    heat: 3,
    music: "alley",
    width: 1900,
    blurb: "Terra batida, mato alto e caixotes.",
    maze: buildMaze(47),
    boss: { name: "Capataz do Beco", hp: 320, variant: "beco" },
    waves: [
      [{ kind: "capanga", n: 2 }, { kind: "sombra", n: 2 }],
      [{ kind: "capanga", n: 3 }, { kind: "sombra", n: 2 }],
      [{ kind: "sombra", n: 2 }, { kind: "boss", n: 1 }],
    ],
  },
  {
    id: "tabuleiro",
    name: "Quadra Verde",
    session: "Palco 04",
    heat: 4,
    music: "tower",
    width: 2100,
    blurb: "Grama, sebes e cercas com vão no meio.",
    maze: buildMaze(71),
    boss: { name: "Lorde Vazio", hp: 380, variant: "tower" },
    waves: [
      [{ kind: "sombra", n: 3 }],
      [{ kind: "sombra", n: 4 }],
      [{ kind: "sombra", n: 2 }, { kind: "boss", n: 1 }],
    ],
  },
];

export function getMap(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

export function getCharacter(id) {
  return CHARACTERS[id] || CHARACTERS.cecilia;
}
