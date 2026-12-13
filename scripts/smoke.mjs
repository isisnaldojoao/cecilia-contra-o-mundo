import { createMatch, emptyInput, setInput, spawnEnemy, step } from "../server/sim.js";

function mash(match, id, frames) {
  for (let i = 0; i < frames; i += 1) {
    setInput(match, id, {
      ...emptyInput(),
      right: true,
      attack: i % 16 === 0,
      jump: i % 55 === 0,
    });
    step(match);
  }
}

const match = createMatch("metro", [
  { id: "p1", name: "João", charId: "joao" },
  { id: "p2", name: "Cecilia", charId: "cecilia" },
]);
match.phase = "fight";
const hero = match.players[0];
const foe = spawnEnemy(match, "capanga", hero.x + 24, hero.z, 0);
const before = foe.hp;
setInput(match, "p1", { ...emptyInput(), attack: true, aimX: foe.x, aimY: foe.z });
step(match);
setInput(match, "p1", emptyInput());
for (let i = 0; i < 24; i += 1) step(match);
if (!(foe.hp < before)) {
  console.error("soco não acertou", { hp: foe.hp, before, x: foe.x, px: hero.x, state: hero.state });
  process.exit(1);
}

const cast = createMatch("metro", [{ id: "p1", name: "João", charId: "joao" }]);
cast.phase = "fight";
const sp = cast.players[0].sp;
setInput(cast, "p1", { ...emptyInput(), persona: true, aimX: cast.players[0].x + 80, aimY: cast.players[0].z });
step(cast);
if (!(cast.players[0].sp < sp) || cast.projectiles.length !== 1) {
  console.error("estouro não saiu", cast.players[0].sp, cast.projectiles.length);
  process.exit(1);
}

const tide = createMatch("calcada", [{ id: "p1", name: "Cecilia", charId: "cecilia" }]);
tide.phase = "fight";
const cecilia = tide.players[0];
const shadow = spawnEnemy(tide, "sombra", cecilia.x + 40, cecilia.z, 0);
const shadowHp = shadow.hp;
setInput(tide, "p1", { ...emptyInput(), persona: true, aimX: shadow.x, aimY: shadow.z });
step(tide);
setInput(tide, "p1", emptyInput());
for (let i = 0; i < 20; i += 1) step(tide);
if (!(shadow.hp < shadowHp)) {
  console.error("maré não acertou", shadow.hp, shadowHp);
  process.exit(1);
}

const live = createMatch("beco", [
  { id: "p1", name: "João", charId: "joao" },
  { id: "p2", name: "Cecilia", charId: "cecilia" },
]);
mash(live, "p1", 90);
mash(live, "p2", 40);
for (let i = 0; i < 80; i += 1) step(live);
if (!live.enemies.length && live.phase === "intro") {
  console.error("a introdução não chamou a onda");
  process.exit(1);
}

const coop = createMatch("metro", [{ id: "p1", name: "Cecilia", charId: "cecilia" }], "coop");
for (let i = 0; i < 80; i += 1) step(coop);
if (coop.versus || coop.players.length !== 2 || coop.players[1].charId !== "joao" || coop.enemies.length === 0) {
  console.error("coop não abriu a onda", coop.versus, coop.players.length, coop.players[1]?.charId, coop.enemies.length, coop.phase);
  process.exit(1);
}

const slide = createMatch("metro", [
  { id: "p1", name: "João", charId: "joao" },
  { id: "p2", name: "Cecilia", charId: "cecilia" },
]);
slide.phase = "fight";
const body = slide.players[0];
for (let i = 0; i < 90; i += 1) {
  setInput(slide, "p1", { ...emptyInput(), right: true, down: true, aimX: body.x + 30, aimY: body.z + 30 });
  step(slide);
}
const col = Math.floor(body.x / 36);
const row = Math.floor(body.z / 36);
const cell = slide.maze[row]?.[col];
if (!Number.isFinite(body.x) || cell === "#" || cell === "c" || cell === "o") {
  console.error("colisão prendeu na parede", body.x, body.z, cell);
  process.exit(1);
}

const duel = createMatch("metro", [{ id: "p1", name: "João", charId: "joao" }], "coop");
duel.phase = "fight";
const jo = duel.players[0];
const cec = duel.players.find((p) => p.charId === "cecilia");
cec.x = jo.x + 64;
cec.z = jo.z;
cec.invuln = 0;
const cecHp = cec.hp;
const cecX = cec.x;
setInput(duel, "p1", { ...emptyInput(), attack: true, aimX: cec.x, aimY: cec.z });
step(duel);
setInput(duel, "p1", emptyInput());
for (let i = 0; i < 16; i += 1) step(duel);
if (!(cec.hp < cecHp) || !(cec.x > cecX + 6)) {
  console.error("tiro não empurrou a cecilia", { hp: cec.hp, before: cecHp, x: cec.x, from: cecX });
  process.exit(1);
}

console.log("smoke ok", {
  punch: `${before} -> ${foe.hp}`,
  tide: `${shadowHp} -> ${shadow.hp}`,
  phase: live.phase,
  enemies: live.enemies.length,
  cecilia: `${cecHp} -> ${cec.hp}`,
});
