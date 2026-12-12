/**
 * Розрахунок ризику збитковості товару на клієнті під час редагування ціни в адмінці.
 * Використовує реальні відсотки кешбеку (всі 5 рангів) і рефералки з /api/admin/margin-audit.
 */
export function ceilCents(val) {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.ceil(val * 100 - 1e-9) / 100;
}

export function breakevenPrice(cost, totalPct) {
  if (!Number.isFinite(cost) || cost <= 0) return 0;
  if (totalPct >= 99) return Math.round(cost * 10000) / 100;
  return ceilCents(cost / (1 - totalPct / 100));
}

export function evaluateLiveMargin(priceRaw, costRaw, category, rates) {
  if (!rates) return null;
  const price = parseFloat(priceRaw);
  const cost = parseFloat(costRaw);
  if (!Number.isFinite(price) || !Number.isFinite(cost) || cost <= 0 || price <= 0) {
    return null;
  }

  const tiers = Array.isArray(rates.tiers) ? rates.tiers : [];
  const maxCbPct = Number(rates.max_cashback_by_cat?.[category] ?? 0);
  const refPct = Number(rates.referral_by_cat?.[category] ?? 0);

  let firstLossCb = null;
  let firstLossFull = null;

  for (const t of tiers) {
    const tName = t.name || t.id || 'Tier';
    const cbPct = Number(t[category] ?? 0);
    const profCb = price - cost - price * (cbPct / 100);
    const profFull = price - cost - price * ((cbPct + refPct) / 100);
    if (!firstLossCb && profCb < -1e-6) {
      firstLossCb = `${tName} (${cbPct}%)`;
    }
    if (!firstLossFull && profFull < -1e-6) {
      firstLossFull = `${tName} (${cbPct}%${refPct > 0 ? ` + ${refPct}% реф.` : ''})`;
    }
  }

  const worstCb = price - cost - price * (maxCbPct / 100);
  const worstFull = price - cost - price * ((maxCbPct + refPct) / 100);
  const minPriceCb = breakevenPrice(cost, maxCbPct);
  const minPriceFull = breakevenPrice(cost, maxCbPct + refPct);

  let level = 'ok';
  if (price <= cost || worstCb < -1e-6) {
    level = 'critical';
  } else if (worstFull < -1e-6) {
    level = 'warning';
  }

  return {
    level,
    maxCbPct,
    refPct,
    worstCb,
    worstFull,
    firstLossCb,
    firstLossFull,
    minPriceCb,
    minPriceFull,
  };
}
