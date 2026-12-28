/**
 * Exact Army Composition Calculator & Manors vs Barracks Optimizer for Lords Mobile.
 * Uses official IGG troop & direct-gem formulas, exact speedup gem costs from GemsBuilder,
 * 120% Speed Up Event boost (x1.20 speedup effectiveness), owned speedup deduction,
 * and reverse "Owned Days -> Max Trap Army" scaling.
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

// Official IGG (baobing) piecewise-linear gem curve for instant Train Now (without speedups)
const IGG_GEM_BREAKPOINTS = [
  [60, 5],
  [600, 47],
  [1800, 90],
  [3600, 130],
  [21600, 510],
  [86400, 1500],
  [259200, 4400],
  [604800, 10000],
  [2592000, 40000],
];

export function calcIggDirectGems(seconds) {
  if (!seconds || seconds <= 0) return 0;
  if (seconds <= 60) return 5;
  for (let i = 1; i < IGG_GEM_BREAKPOINTS.length; i++) {
    const [t0, g0] = IGG_GEM_BREAKPOINTS[i - 1];
    const [t1, g1] = IGG_GEM_BREAKPOINTS[i];
    if (seconds <= t1) {
      return Math.ceil(g0 + ((seconds - t0) * (g1 - g0)) / (t1 - t0));
    }
  }
  const extraSecs = seconds - 2592000;
  return Math.ceil(40000 + extraSecs * (4000 / 259200));
}

// Precompute exact DP table for minimum gem cost covering H speedup hours (0..1440 hours = 60 days)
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
 * When `event120` is true (120% Speed Up Event), each speedup provides 1.2x time
 * (e.g., 24h -> 28.8h, 3d -> 86.4h), which is mathematically exact via ceil(hours / 1.2).
 */
export function minSpeedupCombo(seconds, event120 = false) {
  if (!seconds || seconds <= 0) {
    return { gems: 0, counts: {}, coveredHours: 0, wasteHours: 0 };
  }
  const mult = event120 ? 1.2 : 1.0;
  const exactHours = seconds / 3600;
  const neededHours = Math.ceil(exactHours / mult - 1e-9);
  const counts = {};
  let gems = 0;
  let remHours = Math.max(0, neededHours);

  if (remHours > DP_MAX_HOURS) {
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

  let coveredRawHours = 0;
  for (const sp of STORE_SPEEDUPS) {
    if (counts[sp.id]) coveredRawHours += counts[sp.id] * sp.hours;
  }
  const coveredEffectiveHours = coveredRawHours * mult;

  return {
    gems,
    counts,
    coveredHours: coveredEffectiveHours,
    wasteHours: Math.max(0, coveredEffectiveHours - exactHours),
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
 * MODE 1 ("Target Army -> Required Speedups/Gems & Best Layout"):
 * Evaluates Manors vs Barracks scenarios (1..maxBarracks).
 * Supports:
 *   - `event120`: 120% Speed Up Event (1.2x speedup effectiveness; does NOT apply to direct Train Now gems)
 *   - `ownedDays`: user's existing mixed speedups in days (deducted first so we compute exact deficit to buy!)
 *   - `payMethod`: 'speedups' (Gems Builder optimal speedups) or 'direct_gems' (instant Train Now per batch)
 */
export function evaluateBarracksScenarios({
  tierTotals,
  currentBarracks,
  currentManors,
  capPerBarrack,
  currentSpeed,
  event120 = false,
  ownedDays = 0,
  payMethod = 'speedups',
}) {
  const curB = Math.max(1, Math.min(16, Math.round(Number(currentBarracks) || 1)));
  const curM = Math.max(0, Math.min(16, Math.round(Number(currentManors) || 0)));
  const cap1 = Math.max(100, Math.round(Number(capPerBarrack) || 5000));
  const curSpd = Math.max(0, Number(currentSpeed) || 0);
  const ownedSecsEffective = Math.max(0, Number(ownedDays) || 0) * 86400 * (event120 ? 1.2 : 1.0);
  const mult120 = event120 ? 1.2 : 1.0;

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
    let fullOptimalGems = 0;
    let fullDirectGems = 0;
    let only24hGems = 0;
    let only3dGems = 0;
    const fullOptimalCounts = {};
    const tierBatchTimes = {};

    // Track per-batch descriptors so we can deduct ownedDays accurately from batches!
    const batchList = [];

    for (const [tierKey, units] of activeTiers) {
      const tierInfo = PLANNER_TIERS[tierKey];
      const fullBatches = Math.floor(units / batchSize);
      const remUnits = units % batchSize;

      const fullBatchSecs = (batchSize * tierInfo.time) / speedDiv;
      tierBatchTimes[tierKey] = fullBatchSecs;
      totalSeconds += (units * tierInfo.time) / speedDiv;

      if (fullBatches > 0) {
        totalBatches += fullBatches;
        const cFull = minSpeedupCombo(fullBatchSecs, event120);
        const dFull = calcIggDirectGems(fullBatchSecs);
        fullOptimalGems += cFull.gems * fullBatches;
        fullDirectGems += dFull * fullBatches;
        addCounts(fullOptimalCounts, cFull.counts, fullBatches);

        only24hGems += Math.ceil(fullBatchSecs / (86400 * mult120) - 1e-9) * 1500 * fullBatches;
        only3dGems += Math.ceil(fullBatchSecs / (259200 * mult120) - 1e-9) * 4400 * fullBatches;

        batchList.push({ secs: fullBatchSecs, count: fullBatches, combo: cFull, direct: dFull });
      }

      if (remUnits > 0) {
        totalBatches += 1;
        const remSecs = (remUnits * tierInfo.time) / speedDiv;
        const cRem = minSpeedupCombo(remSecs, event120);
        const dRem = calcIggDirectGems(remSecs);
        fullOptimalGems += cRem.gems;
        fullDirectGems += dRem;
        addCounts(fullOptimalCounts, cRem.counts, 1);

        only24hGems += Math.ceil(remSecs / (86400 * mult120) - 1e-9) * 1500;
        only3dGems += Math.ceil(remSecs / (259200 * mult120) - 1e-9) * 4400;

        batchList.push({ secs: remSecs, count: 1, combo: cRem, direct: dRem });
      }
    }

    // Deduct user's owned speedup days (mixed bag) first to compute EXACT deficit to buy
    const deficitSeconds = Math.max(0, totalSeconds - ownedSecsEffective);
    const deficitDaysRaw = deficitSeconds / (86400 * mult120);
    let buyOptimalGems = fullOptimalGems;
    let buyDirectGems = fullDirectGems;
    let buyCounts = { ...fullOptimalCounts };

    if (ownedSecsEffective > 0) {
      if (deficitSeconds <= 0) {
        buyOptimalGems = 0;
        buyDirectGems = 0;
        buyCounts = {};
      } else {
        // Consume owned seconds across batches (starting with worst-efficiency short remainder batches first)
        let remOwned = ownedSecsEffective;
        buyOptimalGems = 0;
        buyDirectGems = 0;
        buyCounts = {};

        for (const item of batchList) {
          if (remOwned <= 0) {
            buyOptimalGems += item.combo.gems * item.count;
            buyDirectGems += item.direct * item.count;
            addCounts(buyCounts, item.combo.counts, item.count);
            continue;
          }
          const groupTotalSecs = item.secs * item.count;
          if (remOwned >= groupTotalSecs) {
            remOwned -= groupTotalSecs;
            continue;
          }
          const coveredFull = Math.floor(remOwned / item.secs);
          remOwned -= coveredFull * item.secs;
          const remainingCount = item.count - coveredFull;
          if (remainingCount > 0) {
            // One partial batch gets remainder of owned speedups
            const partialSecs = Math.max(0, item.secs - remOwned);
            remOwned = 0;
            if (partialSecs > 0) {
              const cPart = minSpeedupCombo(partialSecs, event120);
              buyOptimalGems += cPart.gems;
              buyDirectGems += calcIggDirectGems(partialSecs);
              addCounts(buyCounts, cPart.counts, 1);
            }
            const untouched = remainingCount - 1;
            if (untouched > 0) {
              buyOptimalGems += item.combo.gems * untouched;
              buyDirectGems += item.direct * untouched;
              addCounts(buyCounts, item.combo.counts, untouched);
            }
          }
        }
      }
    }

    const primaryTier = tierBatchTimes.T4
      ? 'T4'
      : tierBatchTimes.T3
        ? 'T3'
        : tierBatchTimes.T2
          ? 'T2'
          : 'T1';

    const rankingGems = payMethod === 'direct_gems' ? buyDirectGems : buyOptimalGems;

    scenarios.push({
      barracks: b,
      manors,
      delta,
      speed,
      batchSize,
      isCurrent: b === curB,
      totalSeconds,
      totalDays: totalSeconds / 86400,
      requiredSpeedupDays: totalSeconds / (86400 * mult120),
      deficitSeconds,
      deficitDaysRaw,
      totalBatches,
      primaryTier,
      primaryBatchSecs: tierBatchTimes[primaryTier] || 0,
      tierBatchTimes,
      fullOptimalGems,
      fullDirectGems,
      optimalGems: buyOptimalGems,
      directGems: buyDirectGems,
      rankingGems,
      only24hGems,
      only3dGems,
      optimalCounts: buyCounts,
    });
  }

  let bestScenario = scenarios[0] || null;
  for (const sc of scenarios) {
    if (sc.rankingGems < bestScenario.rankingGems) {
      bestScenario = sc;
    }
  }
  const currentScenario = scenarios.find((s) => s.isCurrent) || scenarios[0] || null;

  return { scenarios, bestScenario, currentScenario };
}

/**
 * MODE 2 ("Owned Speedups (e.g. 7000d) -> How many troops of my desired ratio I can train"):
 * Scales user's desired troop ratio across all active tiers/types to fit `ownedDays`
 * (with optional 120% Speed Up Event x1.20 multiplier!).
 * Evaluates every Manors/Barracks layout (1..maxBarracks) so the player sees exact
 * troop counts, final +Might, required resources/banks, and how each Manor (+20%) boosts army size.
 */
export function evaluateFromOwnedSpeedups({
  ownedDays,
  ratioInput,
  subsidies,
  currentBarracks,
  currentManors,
  capPerBarrack,
  currentSpeed,
  event120 = false,
}) {
  const rawDays = Math.max(0, Number(ownedDays) || 0);
  const mult120 = event120 ? 1.2 : 1.0;
  const effectiveSeconds = rawDays * 86400 * mult120;

  const curB = Math.max(1, Math.min(16, Math.round(Number(currentBarracks) || 1)));
  const curM = Math.max(0, Math.min(16, Math.round(Number(currentManors) || 0)));
  const cap1 = Math.max(100, Math.round(Number(capPerBarrack) || 5000));
  const curSpd = Math.max(0, Number(currentSpeed) || 0);

  // Sum weighted base-seconds of 1 "ratio unit"
  let baseSecondsPerScale = 0;
  const weights = {};
  for (const [tierKey, tierInfo] of Object.entries(PLANNER_TIERS)) {
    const row = ratioInput[tierKey] || {};
    weights[tierKey] = {};
    for (const typeKey of Object.keys(PLANNER_TYPE_MASK)) {
      const w = Math.max(0, parseFloat(row[typeKey]) || 0);
      weights[tierKey][typeKey] = w;
      if (w > 0) {
        baseSecondsPerScale += w * tierInfo.time;
      }
    }
  }

  if (rawDays <= 0 || baseSecondsPerScale <= 0) {
    return {
      effectiveDays: rawDays * mult120,
      scenarios: [],
      bestScenario: null,
      currentScenario: null,
    };
  }

  const totalSlots = curB + curM;
  const maxTestBarracks = Math.max(curB, Math.min(totalSlots, 12));
  const scenarios = [];

  for (let b = 1; b <= maxTestBarracks; b++) {
    const delta = b - curB;
    const manors = curM - delta;
    if (manors < 0) continue;

    const speed = Math.max(0, curSpd - delta * 20);
    const batchSize = b * cap1;
    const speedDiv = 1 + speed / 100;

    // Total base seconds available = effectiveSeconds * (1 + speed/100)
    const scale = (effectiveSeconds * speedDiv) / baseSecondsPerScale;

    const builtArmy = {};
    for (const tierKey of Object.keys(PLANNER_TIERS)) {
      builtArmy[tierKey] = {};
      for (const typeKey of Object.keys(PLANNER_TYPE_MASK)) {
        const w = weights[tierKey][typeKey] || 0;
        builtArmy[tierKey][typeKey] = w > 0 ? Math.floor(w * scale) : 0;
      }
    }

    const comp = evaluateArmyComposition(builtArmy, subsidies);

    // Representative batch time for T4 (or highest active tier)
    const primaryTier = comp.tierTotals.T4
      ? 'T4'
      : comp.tierTotals.T3
        ? 'T3'
        : comp.tierTotals.T2
          ? 'T2'
          : 'T1';
    const primaryBatchSecs = (batchSize * PLANNER_TIERS[primaryTier].time) / speedDiv;

    // Also compute what it would cost in direct Train Now gems for this exact army
    let directGemsEquiv = 0;
    for (const [tierKey, units] of Object.entries(comp.tierTotals)) {
      const tInfo = PLANNER_TIERS[tierKey];
      const fullB = Math.floor(units / batchSize);
      const remU = units % batchSize;
      if (fullB > 0) {
        directGemsEquiv += calcIggDirectGems((batchSize * tInfo.time) / speedDiv) * fullB;
      }
      if (remU > 0) {
        directGemsEquiv += calcIggDirectGems((remU * tInfo.time) / speedDiv);
      }
    }

    scenarios.push({
      barracks: b,
      manors,
      delta,
      speed,
      batchSize,
      isCurrent: b === curB,
      primaryTier,
      primaryBatchSecs,
      builtArmy,
      composition: comp,
      totalUnits: comp.totalUnits,
      totalMight: comp.totalMight,
      banks44444: comp.banks44444,
      directGemsEquiv,
    });
  }

  let bestScenario = scenarios[0] || null;
  for (const sc of scenarios) {
    if (sc.totalUnits > bestScenario.totalUnits) {
      bestScenario = sc;
    }
  }
  const currentScenario = scenarios.find((s) => s.isCurrent) || scenarios[0] || null;

  return {
    effectiveDays: rawDays * mult120,
    scenarios,
    bestScenario,
    currentScenario,
  };
}
