const crypto = require("crypto");
const { ARENA, TEAM_CONFIG } = require("./config");

const ITEM_LIFETIME_MIN_MS = 4000;
const ITEM_LIFETIME_MAX_MS = 6000;
const ITEM_BLINK_MS = 2000;
const MAX_ITEMS_ON_SCREEN = 6;
const MINIMUM_MATCH_SPAWNS = {
  huevo: 1,
  bamba: 1,
  tHotel: 1,
  txakoli: 5,
  miguel: 2
};
const ITEM_SPAWN_MODE = process.env.ITEM_SPAWN_MODE || "minimum";
if (ITEM_SPAWN_MODE !== "timed" && ITEM_SPAWN_MODE !== "minimum") {
  throw new Error(`Invalid ITEM_SPAWN_MODE "${ITEM_SPAWN_MODE}". Use "timed" or "minimum".`);
}

const ITEM_TYPES = [
  { type: "huevo", points: 1, color: "#6feb9f", icon: "/assets/icons/huevo.png", spawnMinMs: 2000, spawnMaxMs: 4000, maxCount: 5 },
  { type: "bamba", points: 2, color: "#62A9E8", icon: "/assets/icons/bamba.png", spawnMinMs: 4000, spawnMaxMs: 8000, maxCount: 4 },
  { type: "tHotel", points: 3, color: "#dad5d5", icon: "/assets/icons/tokioHotel.png", spawnMinMs: 6000, spawnMaxMs: 10000, maxCount: 3 },
  { type: "txakoli", points: 5, color: "#69B77A", label: "🍾", spawnMinMs: 8000, spawnMaxMs: 12000, maxCount: 2 },
  { type: "miguel", points: 10, color: "#1b1a1a", icon: "/assets/icons/miguel.png", spawnMinMs: 10000, spawnMaxMs: 15000, maxCount: 1 }
];

function getItemSpawnDelay(type) {
  const config = ITEM_TYPES.find(item => item.type === type);
  if (!config) throw new Error(`Unknown collectible type: ${type}`);
  return Math.round(config.spawnMinMs + Math.random() * (config.spawnMaxMs - config.spawnMinMs));
}

function getMaxItemsForOwls(owlCount, maxItems = MAX_ITEMS_ON_SCREEN) {
  return Math.ceil(maxItems * owlCount / TEAM_CONFIG.length);
}

function spawnItem(type, now = Date.now(), { permanent = false, playArea = ARENA } = {}) {
  const itemType = ITEM_TYPES.find(item => item.type === type);
  if (!itemType) throw new Error(`Unknown collectible type: ${type}`);
  const lifetime = permanent ? null :
    ITEM_LIFETIME_MIN_MS + Math.random() * (ITEM_LIFETIME_MAX_MS - ITEM_LIFETIME_MIN_MS);
  const item = {
    id: crypto.randomUUID(),
    x: playArea.x + 35 + Math.random() * (playArea.w - 70),
    y: playArea.y + 35 + Math.random() * (playArea.h - 70),
    rotation: Math.random() * 360,
    type: itemType.type,
    points: itemType.points,
    color: itemType.color,
    label: itemType.label,
    icon: itemType.icon
  };
  if (!permanent) {
    item.blinkAt = now + lifetime - ITEM_BLINK_MS;
    item.expiresAt = now + lifetime;
  }
  return item;
}

function spawnWeightedItemsToCapacity(
  items,
  maxItems = MAX_ITEMS_ON_SCREEN,
  random = Math.random,
  eligibleTypes = ITEM_TYPES,
  { permanent = false, playArea = ARENA } = {}
) {
  const additions = [];
  const activeCounts = new Map(ITEM_TYPES.map(itemType => [itemType.type, 0]));
  for (const item of items) {
    if (activeCounts.has(item.type)) {
      activeCounts.set(item.type, activeCounts.get(item.type) + 1);
    }
  }

  while (items.length + additions.length < maxItems) {
    const candidates = eligibleTypes.filter(itemType =>
      activeCounts.get(itemType.type) < itemType.maxCount
    );
    if (candidates.length === 0) break;

    const totalWeight = candidates.reduce((sum, itemType) => sum + 1 / itemType.points, 0);
    let remainingWeight = random() * totalWeight;
    let selected = candidates[candidates.length - 1];
    for (const itemType of candidates) {
      remainingWeight -= 1 / itemType.points;
      if (remainingWeight < 0) {
        selected = itemType;
        break;
      }
    }

    additions.push(spawnItem(selected.type, Date.now(), { permanent, playArea }));
    activeCounts.set(selected.type, activeCounts.get(selected.type) + 1);
  }
  return additions;
}

function spawnInitialItems(maxItems, { permanent = false, playArea = ARENA } = {}) {
  const commonTypes = ITEM_TYPES.filter(itemType => itemType.points <= 3);
  const initialItems = commonTypes.map(itemType => spawnItem(itemType.type, Date.now(), { permanent, playArea }));
  if (maxItems <= initialItems.length) return initialItems.slice(0, maxItems);
  return [
    ...initialItems,
    ...spawnWeightedItemsToCapacity(initialItems, maxItems, Math.random, commonTypes, { permanent, playArea })
  ];
}

function spawnItemsToMeetMatchMinimums(
  items,
  now,
  spawnCounts,
  nextSpawnAt,
  maxItems,
  { permanent = false, playArea = ARENA } = {}
) {
  const additions = [];
  const activeCounts = new Map(ITEM_TYPES.map(itemType => [itemType.type, 0]));
  for (const item of items) {
    if (activeCounts.has(item.type)) {
      activeCounts.set(item.type, activeCounts.get(item.type) + 1);
    }
  }

  while (items.length + additions.length < maxItems) {
    const candidates = ITEM_TYPES.filter(itemType =>
      (spawnCounts[itemType.type] || 0) < MINIMUM_MATCH_SPAWNS[itemType.type] &&
      now >= nextSpawnAt[itemType.type] &&
      activeCounts.get(itemType.type) < itemType.maxCount
    );
    if (candidates.length === 0) break;

    const missingFirstRareType = ITEM_TYPES.some(itemType =>
      MINIMUM_MATCH_SPAWNS[itemType.type] > 1 && (spawnCounts[itemType.type] || 0) === 0
    );
    const eligibleCandidates = candidates.filter(itemType =>
      !missingFirstRareType ||
      MINIMUM_MATCH_SPAWNS[itemType.type] === 1 ||
      (spawnCounts[itemType.type] || 0) === 0
    );
    if (eligibleCandidates.length === 0) break;

    const nextType = eligibleCandidates.reduce((selected, candidate) => {
      if (!selected) return candidate;
      const selectedProgress = (spawnCounts[selected.type] || 0) / MINIMUM_MATCH_SPAWNS[selected.type];
      const candidateProgress = (spawnCounts[candidate.type] || 0) / MINIMUM_MATCH_SPAWNS[candidate.type];
      return candidateProgress < selectedProgress ? candidate : selected;
    }, null);

    additions.push(spawnItem(nextType.type, now, { permanent, playArea }));
    activeCounts.set(nextType.type, activeCounts.get(nextType.type) + 1);
    spawnCounts[nextType.type] = (spawnCounts[nextType.type] || 0) + 1;
    nextSpawnAt[nextType.type] = spawnCounts[nextType.type] < MINIMUM_MATCH_SPAWNS[nextType.type]
      ? now + getItemSpawnDelay(nextType.type)
      : Infinity;
  }
  return additions;
}

module.exports = {
  ITEM_TYPES,
  ITEM_SPAWN_MODE,
  MAX_ITEMS_ON_SCREEN,
  MINIMUM_MATCH_SPAWNS,
  getMaxItemsForOwls,
  spawnItem,
  spawnInitialItems,
  spawnWeightedItemsToCapacity,
  spawnItemsToMeetMatchMinimums,
  getItemSpawnDelay
};
