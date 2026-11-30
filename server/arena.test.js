const test = require("node:test");
const assert = require("node:assert/strict");
const { getPlayArea } = require("./config");
const { spawnItem } = require("./items");
const { stepPhysics, OWL_RADIUS } = require("./physics");

test("play area shrinks by owl count while staying centered", () => {
  const expectedDimensions = [
    [330, 205],
    [420, 260],
    [510, 316],
    [600, 372]
  ];

  expectedDimensions.forEach(([width, height], index) => {
    const area = getPlayArea(index + 1);
    assert.equal(area.w, width);
    assert.equal(area.h, height);
    assert.equal(area.x + area.w / 2, 300);
    assert.equal(area.y + area.h / 2, 186);
  });
});

test("new items spawn inside the scaled play area", () => {
  const area = getPlayArea(1);

  for (let index = 0; index < 25; index++) {
    const item = spawnItem("huevo", 0, { permanent: true, playArea: area });
    assert.ok(item.x >= area.x + 35 && item.x <= area.x + area.w - 35);
    assert.ok(item.y >= area.y + 35 && item.y <= area.y + area.h - 35);
  }
});

test("physics keeps owls within the scaled play area", () => {
  const playArea = getPlayArea(1);
  const team = {
    x: playArea.x,
    y: playArea.y,
    dx: 0,
    dy: 0,
    knockbackX: 0,
    knockbackY: 0,
    slippingUntil: 0
  };
  const room = {
    playArea,
    teams: [team],
    collisionCooldowns: new Map(),
    collisions: []
  };

  stepPhysics(room, 1000, 0.05);

  assert.equal(team.x, playArea.x + OWL_RADIUS);
  assert.equal(team.y, playArea.y + OWL_RADIUS);
});
