const ARENA = { w: 600, h: 372 };
const PLAY_AREA_SHRINK_PER_MISSING_OWL = 0.15;
const GAME_MS = 60000;
const TICK_MS = 50;
const TEAM_CONFIG = [
  { id: "owl-1", name: "Búho amarillo", color: "#F4C542", spawnX: 525, spawnY: 175 },
  { id: "owl-2", name: "Búho azul", color: "#58A6E7", spawnX: 100, spawnY: 322 },
  { id: "owl-3", name: "Búho verde", color: "#67C587", spawnX: 525, spawnY: 175 },
  { id: "owl-4", name: "Búho morado", color: "#B985E8", spawnX: 100, spawnY: 322 }
];
const AXES = ["vertical", "horizontal"];
const MAX_PILOTS = TEAM_CONFIG.length * 2;

function getPlayArea(owlCount) {
  const activeOwls = Math.max(1, Math.min(TEAM_CONFIG.length, owlCount));
  const scale = 1 - (TEAM_CONFIG.length - activeOwls) * PLAY_AREA_SHRINK_PER_MISSING_OWL;
  const w = Math.round(ARENA.w * scale);
  const h = Math.round(ARENA.h * scale);
  return {
    x: (ARENA.w - w) / 2,
    y: (ARENA.h - h) / 2,
    w,
    h
  };
}

function makeTeams() {
  return TEAM_CONFIG.map(team => ({
    ...team,
    x: team.spawnX,
    y: team.spawnY,
    dx: 0, dy: 0,
    knockbackX: 0, knockbackY: 0,
    slippingUntil: 0,
    slipX: 0, slipY: 0,
    score: 0,
    verticalId: null,
    horizontalId: null
  }));
}

module.exports = {
  ARENA,
  GAME_MS,
  TICK_MS,
  TEAM_CONFIG,
  AXES,
  MAX_PILOTS,
  getPlayArea,
  makeTeams
};
