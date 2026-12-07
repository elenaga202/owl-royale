const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ITEM_TYPES,
  MAX_ITEMS_ON_SCREEN,
  MINIMUM_MATCH_SPAWNS,
  getMaxItemsForOwls,
  spawnItem,
  spawnInitialItems,
  spawnWeightedItemsToCapacity,
  spawnItemsToMeetMatchMinimums
} = require("./items");

test("item capacity scales proportionally with the number of playing owls", () => {
  assert.deepEqual(
    [1, 2, 3, 4].map(owlCount => getMaxItemsForOwls(owlCount)),
    [2, 3, 5, 6]
  );
  assert.deepEqual(
    [1, 2, 3, 4].map(owlCount => getMaxItemsForOwls(owlCount, 5)),
    [2, 3, 4, 5]
  );
});

test("initial items include all common types and exclude txakoli and Miguel", () => {
  const minimumInitial = spawnInitialItems(7, { permanent: true });
  const timedInitial = spawnInitialItems(3);

  assert.equal(minimumInitial.length, 7);
  assert.equal(timedInitial.length, 3);
  for (const items of [minimumInitial, timedInitial]) {
    assert.deepEqual(
      new Set(items.map(item => item.type)),
      new Set(["huevo", "bamba", "tHotel"])
    );
  }
  assert.ok(minimumInitial.every(item => !Object.hasOwn(item, "expiresAt")));
  assert.ok(timedInitial.every(item => item.expiresAt > item.blinkAt));
  for (const itemType of ITEM_TYPES) {
    assert.ok(minimumInitial.filter(item => item.type === itemType.type).length <= itemType.maxCount);
  }
});

test("spawned items receive a random rotation between 0 and 360 degrees", () => {
  const items = spawnInitialItems(7, { permanent: true });

  assert.ok(items.every(item => Number.isFinite(item.rotation) && item.rotation >= 0 && item.rotation < 360));
});

test("initial items fit within the scaled capacity", () => {
  for (let owlCount = 1; owlCount <= 4; owlCount++) {
    const maxItems = getMaxItemsForOwls(owlCount);
    const initialItems = spawnInitialItems(Math.min(7, maxItems));
    assert.ok(initialItems.length <= maxItems);
  }
});

test("delayed rare spawns meet match minimums without spawning at game start", () => {
  let now = 0;
  const activeItems = spawnInitialItems(3);
  const spawnCounts = Object.fromEntries(ITEM_TYPES.map(itemType => [
    itemType.type,
    activeItems.filter(item => item.type === itemType.type).length
  ]));
  const nextSpawnAt = { txakoli: 8000, miguel: 12000 };

  assert.equal(spawnItemsToMeetMatchMinimums(activeItems, now, spawnCounts, nextSpawnAt, 5).length, 0);

  while (Object.entries(MINIMUM_MATCH_SPAWNS).some(([type, minimum]) => spawnCounts[type] < minimum)) {
    now = Math.max(now, Math.min(...Object.keys(MINIMUM_MATCH_SPAWNS)
      .filter(type => spawnCounts[type] < MINIMUM_MATCH_SPAWNS[type])
      .map(type => nextSpawnAt[type])));
    if (activeItems.length >= 5) {
      const fullQuotaRare = activeItems.find(item => {
        const type = ITEM_TYPES.find(itemType => itemType.type === item.type);
        const activeCount = activeItems.filter(activeItem => activeItem.type === item.type).length;
        return MINIMUM_MATCH_SPAWNS[item.type] > 1 &&
          spawnCounts[item.type] < MINIMUM_MATCH_SPAWNS[item.type] &&
          nextSpawnAt[item.type] <= now &&
          activeCount >= type.maxCount;
      });
      const itemToCollect = fullQuotaRare || activeItems.find(item => MINIMUM_MATCH_SPAWNS[item.type] === 1);
      activeItems.splice(activeItems.indexOf(itemToCollect), 1);
    }

    const additions = spawnItemsToMeetMatchMinimums(activeItems, now, spawnCounts, nextSpawnAt, 5);
    assert.ok(additions.length > 0);
    activeItems.push(...additions);
    for (const itemType of ITEM_TYPES) {
      assert.ok(activeItems.filter(item => item.type === itemType.type).length <= itemType.maxCount);
    }
    assert.ok(activeItems.length <= 5);
  }

  assert.deepEqual(spawnCounts, MINIMUM_MATCH_SPAWNS);
});

test("weighted refills favor lower-point items and respect per-type limits", () => {
  const commonFirst = spawnWeightedItemsToCapacity([], 1, () => 0);
  const rareFirst = spawnWeightedItemsToCapacity([], 1, () => 0.999999);
  const commonTypes = ITEM_TYPES.filter(itemType => itemType.points <= 3);
  const commonOnly = spawnInitialItems(7);

  assert.equal(commonFirst[0].type, "huevo");
  assert.equal(rareFirst[0].type, "miguel");
  assert.ok(commonOnly.every(item => commonTypes.some(itemType => itemType.type === item.type)));

  const filled = spawnWeightedItemsToCapacity([]);
  assert.equal(filled.length, MAX_ITEMS_ON_SCREEN);
  for (const itemType of ITEM_TYPES) {
    assert.ok(filled.filter(item => item.type === itemType.type).length <= itemType.maxCount);
  }
  assert.ok(filled.every(item => item.expiresAt > item.blinkAt));

  const permanentFill = spawnWeightedItemsToCapacity(
    [],
    MAX_ITEMS_ON_SCREEN,
    Math.random,
    ITEM_TYPES,
    { permanent: true }
  );
  assert.ok(permanentFill.every(item => !Object.hasOwn(item, "expiresAt")));
});
