/**
 * Exact Army Composition Calculator & Manors vs Barracks Optimizer for Lords Mobile.
 * Uses official IGG troop formulas and exact speedup gem costs from GemsBuilder.
 */

export const PLANNER_TIERS = {
  T4: { time: 120, might: 36, rss: 1000, gold: 500, defaultSub: 30 },
  T3: { time: 60, might: 24, rss: 150, gold: 10, defaultSub: 30 },
  T2: { time: 30, might: 8, rss: 100, gold: 5, defaultSub: 40 },
  T1: { time: 15, might: 2, rss: 50, gold: 0, defaultSub: 40 },
};

export const PLANNER_TYPE_MASK = {
  inf: { food: 1, stone: 0, wood: 1, ore: 1 },
  rng: { food: 1, stone: 1, wood: 1, ore: 0 },
  cav: { food: 1, stone: 1, wood: 0, ore: 1 },
  siege: { food: 1, stone: 1, wood: 1, ore: 1 },
};

// Exact speedup catalog matching GemsBuilder.jsx (id, hours, gem cost)
export const STORE_SPEEDUPS = [
  { id: 's8', label: '30d', hours: 720, cost: 40000, icon: 's30d.png' },
  { id: 's7', label: '7d', hours: 168, cost: 10000, icon: 's7d.png' },
  { id: 's6', label: '3d', hours: 72, cost: 4400, icon: 's3d.png' },
  { id: 's5', label: '24h', hours: 24, cost: 1500, icon: 's24h.png' },
  { id: 's4', label: '15h', hours: 15, cost: 1000, icon: 's15h.png' },
  { id: 's3', label: '8h', hours: 8, cost: 650, icon: 's8h.png' },
  { id: 's2', label: '3h', hours: 3, cost: 300, icon: 's3h.png' },
  { id: 's1', label: '60m', hours: 1, cost: 130, icon: 's60m.png' },
];

// Precompute exact DP table for minimum gem cost covering H hours (0..1440 hours = 60 days)
const DP_MAX_HOURS = 1440;
const dpCost = new Int32Array(DP_MAX_HOURS + 1);
const dpChoice = new Int8Array(DP_MAX_HOURS + 1);

(function initSpeedupDP() {
  dpCost[0] = 0;
  dpChoice[0] = -1;
  for (let h = 1; h <= DP_MAX_HOURS; h++) {
    let bestCost = Infinity;
    let bestIdx = STORE_SPEEDUPS.length - 1;
    for (let i = 0; i < STORE_SPEEDUPS.length; i++) {
      const sp = STORE_SPEEDUPS[i];
      const prevH = Math.max(0, h - sp.hours);
      const cand = dpCost[prevH] + sp.cost;
      if (cand < bestCost) {
        bestCost = cand;
        bestIdx = i;
      }
    }
    dpCost[h] = bestCost;
    dpChoice[h] = bestIdx;
  }
})();

/**
 * Exact minimum-gem speedup combination to cover `seconds` of training time.
 * Returns { gems, counts: { s8: n, s7: n, ... }, coveredHours, wasteHours }
 */
export function minSpeedupCombo(seconds) {
  if (!seconds || seconds <= 0) {
    return { gems: 0, counts: {}, coveredHours: 0, wasteHours: 0 };
  }
  const exactHours = seconds / 3600;
  const neededHours = Math.ceil(exactHours);
  const counts = {};
  let gems = 0;
  let remHours = neededHours;

  if (remHours > DP_MAX_HOURS) {
    // Strip 30d chunks keeping remainder inside [720, 1440] so DP can still optimize boundary
    const extra30d = Math.floor((remHours - 720) / 720);
    if (extra30d > 0) {
      counts.s8 = extra30d;
      gems += extra30d * 40000;
      remHours -= extra30d * 720;
    }
  }

  gems += dpCost[remHours];
  let cur = remHours;
  while (cur > 0) {
    const idx = dpChoice[cur];
    const sp = STORE_SPEEDUPS[idx];
    counts[sp.id] = (counts[sp.id] || 0) + 1;
    cur = Math.max(0, cur - sp.hours);
  }

  let coveredHours = 0;
  for (const sp of STORE_SPEEDUPS) {
    if (counts[sp.id]) coveredHours += counts[sp.id] * sp.hours;
  }

  return {
    gems,
    counts,
    coveredHours,
    wasteHours: Math.max(0, coveredHours - exactHours),
  };
}

function addCounts(target, source, mult = 1) {
  if (!mult || mult <= 0) return;
  for (const [k, v] of Object.entries(source || {})) {
    if (v > 0) {
      target[k] = (target[k] || 0) + v * mult;
    }
  }
}

/**
 * Compute aggregate troop counts, might, and 5 resources across all active tiers & troop types.
 * `armyInput`: { T4: { inf, rng, cav, siege }, T2: {...}, T3: {...}, T1: {...} } (values in raw units)
 * `subsidies`: { T4: 30, T2: 40, T3: 30, T1: 40 }
 */
export function evaluateArmyComposition(armyInput, subsidies) {
  let totalUnits = 0;
  let totalMight = 0;
  const rss = { food: 0, stone: 0, wood: 0, ore: 0, gold: 0 };
  const tierTotals = {};

  for (const [tierKey, tierInfo] of Object.entries(PLANNER_TIERS)) {
    const row = armyInput[tierKey] || {};
    const sub = Math.min(100, Math.max(0, parseFloat(subsidies[tierKey]) || 0));
    const costMult = 1 - sub / 100;
    let tUnits = 0;

    for (const [typeKey, mask] of Object.entries(PLANNER_TYPE_MASK)) {
      const units = Math.max(0, Math.round(parseFloat(row[typeKey]) || 0));
      if (units <= 0) continue;
      tUnits += units;
      totalUnits += units;
      totalMight += units * tierInfo.might;
      rss.food += units * tierInfo.rss * mask.food * costMult;
      rss.stone += units * tierInfo.rss * mask.stone * costMult;
      rss.wood += units * tierInfo.rss * mask.wood * costMult;
      rss.ore += units * tierInfo.rss * mask.ore * costMult;
      rss.gold += units * tierInfo.gold * costMult;
    }

    if (tUnits > 0) {
      tierTotals[tierKey] = tUnits;
    }
  }

  const maxRss = Math.max(rss.food, rss.stone, rss.wood, rss.ore, rss.gold);
  const banks44444 = maxRss > 0 ? maxRss / 4e9 : 0;

  return { totalUnits, totalMight, rss, tierTotals, maxRss, banks44444 };
}

/**
 * Evaluate Manors vs Barracks scenarios (1..maxBarracks) for a given army composition.
 * Each Barrack gives `capPerBarrack` units per batch (multiplies with barrack count: b * capPerBarrack).
 * Converting 1 Manor (Lv25) -> 1 Barrack reduces training speed by 20% (and vice versa).
 */
export function evaluateBarracksScenarios({
  tierTotals,
  currentBarracks,
  currentManors,
  capPerBarrack,
  currentSpeed,
}) {
  const curB = Math.max(1, Math.min(16, Math.round(Number(currentBarracks) || 1)));
  const curM = Math.max(0, Math.min(16, Math.round(Number(currentManors) || 0)));
  const cap1 = Math.max(100, Math.round(Number(capPerBarrack) || 5000));
  const curSpd = Math.max(0, Number(currentSpeed) || 0);

  const totalSlots = curB + curM;
  const maxTestBarracks = Math.max(curB, Math.min(totalSlots, 12));
  const activeTiers = Object.entries(tierTotals || {}).filter(([, u]) => u > 0);

  if (activeTiers.length === 0) {
    return { scenarios: [], bestScenario: null, currentScenario: null };
  }

  const scenarios = [];

  for (let b = 1; b <= maxTestBarracks; b++) {
    const delta = b - curB;
    const manors = curM - delta;
    if (manors < 0) continue;

    const speed = Math.max(0, curSpd - delta * 20);
    const batchSize = b * cap1;
    const speedDiv = 1 + speed / 100;

    let totalSeconds = 0;
    let totalBatches = 0;
    let optimalGems = 0;
    let only24hGems = 0;
    let only3dGems = 0;
    let only7dGems = 0;
    let totalWasteHours = 0;
    const optimalCounts = {};
    const tierBatchTimes = {};

    for (const [tierKey, units] of activeTiers) {
      const tierInfo = PLANNER_TIERS[tierKey];
      const fullBatches = Math.floor(units / batchSize);
      const remUnits = units % batchSize;

      const fullBatchSecs = (batchSize * tierInfo.time) / speedDiv;
      tierBatchTimes[tierKey] = fullBatchSecs;
      totalSeconds += (units * tierInfo.time) / speedDiv;

      if (fullBatches > 0) {
        totalBatches += fullBatches;
        const cFull = minSpeedupCombo(fullBatchSecs);
        optimalGems += cFull.gems * fullBatches;
        totalWasteHours += cFull.wasteHours * fullBatches;
        addCounts(optimalCounts, cFull.counts, fullBatches);

        only24hGems += Math.ceil(fullBatchSecs / 86400) * 1500 * fullBatches;
        only3dGems += Math.ceil(fullBatchSecs / 259200) * 4400 * fullBatches;
        only7dGems += Math.ceil(fullBatchSecs / 604800) * 10000 * fullBatches;
      }

      if (remUnits > 0) {
        totalBatches += 1;
        const remSecs = (remUnits * tierInfo.time) / speedDiv;
        const cRem = minSpeedupCombo(remSecs);
        optimalGems += cRem.gems;
        totalWasteHours += cRem.wasteHours;
        addCounts(optimalCounts, cRem.counts, 1);

        only24hGems += Math.ceil(remSecs / 86400) * 1500;
        only3dGems += Math.ceil(remSecs / 259200) * 4400;
        only7dGems += Math.ceil(remSecs / 604800) * 10000;
      }
    }

    // Representative batch time for display (prefer T4 if present, else highest active tier)
    const primaryTier = tierBatchTimes.T4
      ? 'T4'
      : tierBatchTimes.T3
        ? 'T3'
        : tierBatchTimes.T2
          ? 'T2'
          : 'T1';

    scenarios.push({
      barracks: b,
      manors,
      delta,
      speed,
      batchSize,
      isCurrent: b === curB,
      totalSeconds,
      totalDays: totalSeconds / 86400,
      totalBatches,
      primaryTier,
      primaryBatchSecs: tierBatchTimes[primaryTier] || 0,
      tierBatchTimes,
      optimalGems,
      only24hGems,
      only3dGems,
      only7dGems,
      totalWasteHours,
      optimalCounts,
    });
  }

  let bestScenario = scenarios[0] || null;
  for (const sc of scenarios) {
    if (sc.optimalGems < bestScenario.optimalGems) {
      bestScenario = sc;
    }
  }
  const currentScenario = scenarios.find((s) => s.isCurrent) || scenarios[0] || null;

  return { scenarios, bestScenario, currentScenario };
}
