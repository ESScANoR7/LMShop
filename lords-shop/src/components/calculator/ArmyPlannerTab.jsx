import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Castle,
  Gem,
  PackageOpen,
  RotateCcw,
  Plus,
  Minus,
  Check,
  ArrowRight,
  Sparkles,
  Zap,
  Clock,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../context/CurrencyContext';
import { apiGet } from '../../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../../config/api';
import {
  STORE_SPEEDUPS,
  evaluateArmyComposition,
  evaluateBarracksScenarios,
  evaluateFromOwnedSpeedups,
} from '../../utils/armyOptimizer';

const EMPTY_ROW = { inf: '', rng: '', cav: '', siege: '' };

function readPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? v : fallback;
  } catch {
    return fallback;
  }
}

function formatCompact(num) {
  const n = Math.round(num);
  if (!n || n <= 0) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

const ArmyPlannerTab = ({
  trainSpeed,
  setTrainSpeed,
  formatTime,
  bagDays = 0,
  onOpenBag,
  incomingBagTrigger = null,
  event120: externalEvent120,
  setEvent120: externalSetEvent120,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatAmount } = useCurrency();

  // Mode: 'target' (Target Army -> Cost/Deficit) | 'owned' (My X Speedup Days -> Max Trap Army)
  const [plannerMode, setPlannerMode] = useState('target');
  // In 'target' mode: 'speedups' (Gems Builder optimal speedups) | 'direct_gems' (Train Now direct gems)
  const [payMethod, setPayMethod] = useState('speedups');
  // 120% Speed Up Event toggle (synced with parent Calculator when provided)
  const [localEvent120, setLocalEvent120] = useState(false);
  const event120 = externalEvent120 !== undefined ? externalEvent120 : localEvent120;
  const setEvent120 = externalSetEvent120 || setLocalEvent120;

  // User's owned speedup days (used in both modes!)
  const [ownedDays, setOwnedDays] = useState(() => readPref('lt_calc_owned_days', ''));

  // Handle "Transfer from Bag -> Army Planner" trigger
  useEffect(() => {
    if (incomingBagTrigger && incomingBagTrigger.days > 0) {
      setOwnedDays(String(incomingBagTrigger.days.toFixed(2)));
      setPlannerMode('owned');
      setSelectedBarracks(null);
    }
  }, [incomingBagTrigger]);

  // Army composition inputs (in MILLIONS for 'target' mode, or relative weights for 'owned' mode)
  const [armyM, setArmyM] = useState({
    T4: { inf: '4', rng: '4', cav: '4', siege: '' },
    T2: { inf: '10', rng: '10', cav: '10', siege: '' },
    T3: { ...EMPTY_ROW },
    T1: { ...EMPTY_ROW },
  });

  const [subsidies, setSubsidies] = useState({
    T4: '30',
    T2: '40',
    T3: '30',
    T1: '40',
  });

  const [showExtraTiers, setShowExtraTiers] = useState(false);

  // Castle buildings settings (persisted)
  const [currentBarracks, setCurrentBarracks] = useState(() => readPref('lt_calc_barracks', '1'));
  const [currentManors, setCurrentManors] = useState(() => readPref('lt_calc_manors', '15'));
  const [capPerBarrack, setCapPerBarrack] = useState(() => readPref('lt_calc_cap_per_barrack', '13000'));

  // Selected scenario row (null = auto-pick best)
  const [selectedBarracks, setSelectedBarracks] = useState(null);

  // Live store prices from API
  const [storePrices, setStorePrices] = useState({ rssUnitPrice: null, gemRatePer100k: null });

  useEffect(() => {
    try {
      localStorage.setItem('lt_calc_barracks', currentBarracks);
      localStorage.setItem('lt_calc_manors', currentManors);
      localStorage.setItem('lt_calc_cap_per_barrack', capPerBarrack);
      localStorage.setItem('lt_calc_owned_days', ownedDays);
    } catch {}
  }, [currentBarracks, currentManors, capPerBarrack, ownedDays]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiGet(getFullUrl(API_ENDPOINTS.RESOURCES)).catch(() => []),
      apiGet(getFullUrl(API_ENDPOINTS.GEMS)).catch(() => []),
    ]).then(([rssList, gemList]) => {
      if (!active) return;
      let rssPrice = null;
      if (Array.isArray(rssList) && rssList.length > 0) {
        const autoOrFirst = rssList.find((r) => r.auto_delivery_enabled) || rssList[0];
        const p = parseFloat(autoOrFirst?.price);
        if (!Number.isNaN(p) && p > 0) rssPrice = p;
      }
      let gemRate = null;
      if (Array.isArray(gemList) && gemList.length > 0) {
        const p = parseFloat(gemList[0]?.rate);
        if (!Number.isNaN(p) && p > 0) gemRate = p;
      }
      setStorePrices({ rssUnitPrice: rssPrice, gemRatePer100k: gemRate });
    });
    return () => {
      active = false;
    };
  }, []);

  const updateTroopM = (tier, type, value) => {
    setArmyM((prev) => ({
      ...prev,
      [tier]: { ...prev[tier], [type]: value },
    }));
  };

  const updateSubsidy = (tier, raw) => {
    if (raw === '') {
      setSubsidies((prev) => ({ ...prev, [tier]: '' }));
      return;
    }
    const n = parseFloat(raw);
    if (Number.isNaN(n)) return;
    const clamped = Math.min(100, Math.max(0, n));
    setSubsidies((prev) => ({ ...prev, [tier]: String(clamped) }));
  };

  const applyPreset = (presetId) => {
    if (presetId === 'trap_4_10') {
      setArmyM({
        T4: { inf: '4', rng: '4', cav: '4', siege: '' },
        T2: { inf: '10', rng: '10', cav: '10', siege: '' },
        T3: { ...EMPTY_ROW },
        T1: { ...EMPTY_ROW },
      });
    } else if (presetId === 'solo_2_6') {
      setArmyM({
        T4: { inf: '2', rng: '2', cav: '2', siege: '' },
        T2: { inf: '6', rng: '6', cav: '6', siege: '' },
        T3: { ...EMPTY_ROW },
        T1: { ...EMPTY_ROW },
      });
    } else if (presetId === 'rally_6_15') {
      setArmyM({
        T4: { inf: '6', rng: '6', cav: '6', siege: '' },
        T2: { inf: '15', rng: '15', cav: '15', siege: '' },
        T3: { ...EMPTY_ROW },
        T1: { ...EMPTY_ROW },
      });
    }
  };

  const handleReset = () => {
    setArmyM({
      T4: { ...EMPTY_ROW },
      T2: { ...EMPTY_ROW },
      T3: { ...EMPTY_ROW },
      T1: { ...EMPTY_ROW },
    });
    setSelectedBarracks(null);
  };

  const handlePullFromBag = () => {
    if (bagDays > 0) {
      setOwnedDays(bagDays.toFixed(2));
    } else if (onOpenBag) {
      onOpenBag();
    }
  };

  // Filtered ratio input (ignores hidden T3/T1)
  const activeRatio = useMemo(() => {
    const out = {};
    for (const tier of ['T4', 'T2', 'T3', 'T1']) {
      if (!showExtraTiers && (tier === 'T3' || tier === 'T1')) {
        out[tier] = { inf: 0, rng: 0, cav: 0, siege: 0 };
        continue;
      }
      out[tier] = {
        inf: Math.max(0, parseFloat(armyM[tier]?.inf) || 0),
        rng: Math.max(0, parseFloat(armyM[tier]?.rng) || 0),
        cav: Math.max(0, parseFloat(armyM[tier]?.cav) || 0),
        siege: Math.max(0, parseFloat(armyM[tier]?.siege) || 0),
      };
    }
    return out;
  }, [armyM, showExtraTiers]);

  // MODE 1: Target Army -> Units (ratio * 1M)
  const targetArmyUnits = useMemo(() => {
    const out = {};
    for (const tier of ['T4', 'T2', 'T3', 'T1']) {
      out[tier] = {
        inf: activeRatio[tier].inf * 1e6,
        rng: activeRatio[tier].rng * 1e6,
        cav: activeRatio[tier].cav * 1e6,
        siege: activeRatio[tier].siege * 1e6,
      };
    }
    return out;
  }, [activeRatio]);

  const targetComp = useMemo(
    () => evaluateArmyComposition(targetArmyUnits, subsidies),
    [targetArmyUnits, subsidies]
  );

  const safeOwnedDays = Math.max(0, parseFloat(ownedDays) || 0);

  const targetOpt = useMemo(
    () =>
      evaluateBarracksScenarios({
        tierTotals: targetComp.tierTotals,
        currentBarracks,
        currentManors,
        capPerBarrack,
        currentSpeed: trainSpeed,
        event120,
        ownedDays: safeOwnedDays,
        payMethod,
      }),
    [targetComp.tierTotals, currentBarracks, currentManors, capPerBarrack, trainSpeed, event120, safeOwnedDays, payMethod]
  );

  // MODE 2: Owned Speedup Days -> Max Trap Army scaled to ratio
  const ownedOpt = useMemo(
    () =>
      evaluateFromOwnedSpeedups({
        ownedDays: safeOwnedDays,
        ratioInput: activeRatio,
        subsidies,
        currentBarracks,
        currentManors,
        capPerBarrack,
        currentSpeed: trainSpeed,
        event120,
      }),
    [safeOwnedDays, activeRatio, subsidies, currentBarracks, currentManors, capPerBarrack, trainSpeed, event120]
  );

  const activeTargetScenario = useMemo(() => {
    if (!targetOpt.scenarios.length) return null;
    if (selectedBarracks !== null) {
      const found = targetOpt.scenarios.find((s) => s.barracks === selectedBarracks);
      if (found) return found;
    }
    return targetOpt.bestScenario;
  }, [targetOpt, selectedBarracks]);

  const activeOwnedScenario = useMemo(() => {
    if (!ownedOpt.scenarios.length) return null;
    if (selectedBarracks !== null) {
      const found = ownedOpt.scenarios.find((s) => s.barracks === selectedBarracks);
      if (found) return found;
    }
    return ownedOpt.bestScenario;
  }, [ownedOpt, selectedBarracks]);

  const activeComp =
    plannerMode === 'owned' ? activeOwnedScenario?.composition || null : targetComp;

  const estimatedBanksCount = activeComp && activeComp.banks44444 > 0 ? Math.ceil(activeComp.banks44444) : 0;
  const estRssUsd =
    storePrices.rssUnitPrice && estimatedBanksCount > 0
      ? estimatedBanksCount * storePrices.rssUnitPrice
      : null;

  const targetDisplayedGems = activeTargetScenario
    ? payMethod === 'direct_gems'
      ? activeTargetScenario.directGems
      : activeTargetScenario.optimalGems
    : 0;

  const activeGemPacks100k = targetDisplayedGems > 0 ? Math.ceil(targetDisplayedGems / 100000) : 0;
  const estGemsUsd =
    storePrices.gemRatePer100k && activeGemPacks100k > 0
      ? activeGemPacks100k * storePrices.gemRatePer100k
      : null;

  const savingsVsCurrent =
    targetOpt.currentScenario && targetOpt.bestScenario
      ? Math.max(0, targetOpt.currentScenario.rankingGems - targetOpt.bestScenario.rankingGems)
      : 0;

  const ownedExtraTroopsVsCurrent =
    ownedOpt.currentScenario && ownedOpt.bestScenario
      ? Math.max(0, ownedOpt.bestScenario.totalUnits - ownedOpt.currentScenario.totalUnits)
      : 0;

  const handleOpenGemsBuilder = () => {
    if (!activeTargetScenario || activeTargetScenario.optimalGems <= 0) return;
    const prefillSpeedups = STORE_SPEEDUPS.filter(
      (sp) => (activeTargetScenario.optimalCounts[sp.id] || 0) > 0
    ).map((sp) => ({
      id: sp.id,
      quantity: activeTargetScenario.optimalCounts[sp.id],
    }));
    navigate('/gems-builder', {
      state: {
        prefillSpeedups,
        fromCalculator: true,
      },
    });
  };

  const visibleTiers = showExtraTiers ? ['T4', 'T2', 'T3', 'T1'] : ['T4', 'T2'];

  const troopCols = [
    { id: 'inf', label: t('calculator.types.inf', 'Піхота') },
    { id: 'rng', label: t('calculator.types.rng', 'Лучники') },
    { id: 'cav', label: t('calculator.types.cav', 'Кавалерія') },
    { id: 'siege', label: t('calculator.types.siege', 'Осада') },
  ];

  const rssRows = [
    { key: 'food', label: t('calculator.results.food', 'Їжа'), icon: '/items/f60.png' },
    { key: 'stone', label: t('calculator.results.stone', 'Камінь'), icon: '/items/s15.png' },
    { key: 'wood', label: t('calculator.results.wood', 'Дерево'), icon: '/items/w15.png' },
    { key: 'ore', label: t('calculator.results.ore', 'Руда'), icon: '/items/o15.png' },
    { key: 'gold', label: t('calculator.results.gold', 'Золото'), icon: '/items/g6.png', isGold: true },
  ];

  const uDays = t('calculator.units.daysShort', 'дн');

  return (
    <div className="space-y-6">
      {/* Top Mode Bar + 120% Speed Up Event Toggle */}
      <div
        className="rounded-2xl p-4 border flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
      >
        <div
          className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl border w-full lg:w-auto"
          style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
        >
          <button
            type="button"
            onClick={() => {
              setPlannerMode('target');
              setSelectedBarracks(null);
            }}
            className="h-9 px-4 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap"
            style={
              plannerMode === 'target'
                ? { background: 'var(--accent)', color: '#ffffff' }
                : { background: 'transparent', color: 'var(--text-secondary)' }
            }
          >
            {t('calculator.planner.modeTarget', 'Під бажану армію')}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlannerMode('owned');
              setSelectedBarracks(null);
              if (!ownedDays) setOwnedDays(bagDays > 0 ? bagDays.toFixed(2) : '7000');
            }}
            className="h-9 px-4 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap"
            style={
              plannerMode === 'owned'
                ? { background: 'var(--accent)', color: '#ffffff' }
                : { background: 'transparent', color: 'var(--text-secondary)' }
            }
          >
            {t('calculator.planner.modeOwned', 'Під мої прискори')}
          </button>
        </div>

        {/* Right controls: 120% Event + Direct Gems switch */}
        <div className="flex flex-wrap items-center gap-2.5">
          {plannerMode === 'target' && (
            <div
              className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl border"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
            >
              <button
                type="button"
                onClick={() => setPayMethod('speedups')}
                className="h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap"
                style={
                  payMethod === 'speedups'
                    ? { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }
                    : { background: 'transparent', color: 'var(--text-muted)' }
                }
              >
                {t('calculator.planner.paySpeedups', 'Прискорювачами')}
              </button>
              <button
                type="button"
                onClick={() => setPayMethod('direct_gems')}
                className="h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap"
                style={
                  payMethod === 'direct_gems'
                    ? { background: 'var(--gold-muted)', color: 'var(--gold)', border: '1px solid rgba(245, 158, 11, 0.35)' }
                    : { background: 'transparent', color: 'var(--text-muted)' }
                }
              >
                {t('calculator.planner.payDirectGems', 'Напряму за Gems')}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setEvent120((prev) => !prev)}
            className="h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap"
            style={
              event120
                ? {
                    background: 'rgba(16, 185, 129, 0.14)',
                    borderColor: 'rgba(16, 185, 129, 0.45)',
                    color: '#34d399',
                  }
                : {
                    background: 'var(--bg-base)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
            title={t('calculator.planner.event120Tooltip', 'Івент 120% прискорювачів: 24г дає 28.8г (+20% ефективності)')}
          >
            <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{t('calculator.planner.event120Btn', 'Івент 120% прискорів')}</span>
            <span className="font-mono text-[11px] opacity-80">{event120 ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Main 2-column grid (Results LEFT on desktop, Inputs RIGHT on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (desktop): Results & Shop Bridge */}
        <aside className="lg:col-span-5 lg:order-1 space-y-4 lg:sticky lg:top-24">
          <div
            className="rounded-2xl p-6 border space-y-5"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            {/* Headline Army & Might */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {plannerMode === 'owned'
                    ? t('calculator.planner.ownedResultArmy', 'Вийде армії з ваших прискорів')
                    : t('calculator.planner.totalArmy', 'Загальна армія')}
                </span>
                {event120 && (
                  <span
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
                    style={{
                      background: 'rgba(16, 185, 129, 0.1)',
                      borderColor: 'rgba(16, 185, 129, 0.3)',
                      color: '#34d399',
                    }}
                  >
                    ×1.20
                  </span>
                )}
              </div>
              <div
                className="text-3xl font-semibold font-mono tabular-nums tracking-[-0.02em]"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatCompact(activeComp?.totalUnits || 0)}
              </div>
              <div className="flex items-center justify-between text-xs font-mono tabular-nums mt-1.5">
                <span style={{ color: '#34d399' }}>+{formatCompact(activeComp?.totalMight || 0)} Might</span>
                {plannerMode === 'owned' ? (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {safeOwnedDays.toLocaleString()} {uDays}
                    {event120 && ` → ${(safeOwnedDays * 1.2).toFixed(0)} ${uDays}`}
                  </span>
                ) : (
                  activeTargetScenario && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      {activeTargetScenario.totalDays.toFixed(1)} {uDays}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* MODE 2: Exact Troop Breakdown by Tier & Type */}
            {plannerMode === 'owned' && activeOwnedScenario && (
              <div className="pt-4 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.planner.troopBreakdownTitle', 'Склад трапки по типах')}
                  </span>
                  <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                    {activeOwnedScenario.barracks} {t('calculator.planner.barrackShort', 'каз.')} ·{' '}
                    {activeOwnedScenario.manors} {t('calculator.planner.manorShort', 'маєт.')} ({activeOwnedScenario.speed}%)
                  </span>
                </div>

                <div className="space-y-2">
                  {(['T4', 'T3', 'T2', 'T1']).map((tierKey) => {
                    const row = activeOwnedScenario.builtArmy[tierKey];
                    if (!row) return null;
                    const tierSum = row.inf + row.rng + row.cav + row.siege;
                    if (tierSum <= 0) return null;

                    return (
                      <div
                        key={tierKey}
                        className="rounded-xl p-3 border space-y-1.5"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {tierKey}
                          </span>
                          <span className="font-mono tabular-nums" style={{ color: 'var(--gold)' }}>
                            {formatCompact(tierSum)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                          {troopCols.map((c) => {
                            const v = row[c.id] || 0;
                            if (v <= 0) return null;
                            return (
                              <div key={c.id} className="flex items-center justify-between">
                                <span style={{ color: 'var(--text-muted)' }}>{c.label}</span>
                                <span className="font-mono font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                  {formatCompact(v)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Best Scenario Summary Banner */}
            {plannerMode === 'target' && targetOpt.bestScenario && (
              <div
                className="rounded-xl p-3.5 border space-y-1.5"
                style={{
                  background: 'rgba(16, 185, 129, 0.08)',
                  borderColor: 'rgba(16, 185, 129, 0.28)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold inline-flex items-center gap-1.5" style={{ color: '#34d399' }}>
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{t('calculator.planner.bestBuildTitle', 'Найвигідніша схема')}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {targetOpt.bestScenario.barracks} {t('calculator.planner.barrackShort', 'каз.')} /{' '}
                    {targetOpt.bestScenario.manors} {t('calculator.planner.manorShort', 'маєт.')}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {targetOpt.bestScenario.rankingGems <= 0
                    ? t('calculator.planner.ownedCoversAll', 'Ваших прискорювачів вистачає повністю — докуповувати Gems не потрібно')
                    : targetOpt.bestScenario.isCurrent
                      ? t('calculator.planner.alreadyOptimal', 'Ваша поточна кількість казарм вже найвигідніша по Gems')
                      : targetOpt.bestScenario.delta > 0
                        ? t('calculator.planner.addBarracksAdvice', {
                            delta: targetOpt.bestScenario.delta,
                            saved: formatCompact(savingsVsCurrent),
                            defaultValue: `Додайте +${targetOpt.bestScenario.delta} казарм замість маєтків — економія ${formatCompact(savingsVsCurrent)} Gems`,
                          })
                        : t('calculator.planner.removeBarracksAdvice', {
                            delta: Math.abs(targetOpt.bestScenario.delta),
                            saved: formatCompact(savingsVsCurrent),
                            defaultValue: `Знесіть ${Math.abs(targetOpt.bestScenario.delta)} казарм на користь маєтків — економія ${formatCompact(savingsVsCurrent)} Gems`,
                          })}
                </p>
              </div>
            )}

            {plannerMode === 'owned' && ownedOpt.bestScenario && (
              <div
                className="rounded-xl p-3.5 border space-y-1.5"
                style={{
                  background: 'rgba(16, 185, 129, 0.08)',
                  borderColor: 'rgba(16, 185, 129, 0.28)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold inline-flex items-center gap-1.5" style={{ color: '#34d399' }}>
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{t('calculator.planner.maxArmyLayout', 'Максимум армії з ваших днів')}</span>
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {ownedOpt.bestScenario.barracks} {t('calculator.planner.barrackShort', 'каз.')} /{' '}
                    {ownedOpt.bestScenario.manors} {t('calculator.planner.manorShort', 'маєт.')}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {ownedOpt.bestScenario.isCurrent
                    ? t('calculator.planner.ownedLayoutOptimal', 'Ваша поточна схема вже дає максимум військ із наявних прискорів')
                    : t('calculator.planner.ownedLayoutAdvice', {
                        manors: ownedOpt.bestScenario.manors,
                        extra: formatCompact(ownedExtraTroopsVsCurrent),
                        defaultValue: `При ${ownedOpt.bestScenario.manors} маєтках (25р) отримаєте на +${formatCompact(ownedExtraTroopsVsCurrent)} більше військ із тих самих прискорів`,
                      })}
                </p>
              </div>
            )}

            {/* Required Resources */}
            {activeComp && (
              <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.resources', 'Потрібні ресурси')}
                  </span>
                  {estimatedBanksCount > 0 && (
                    <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--gold)' }}>
                      ~{estimatedBanksCount} {t('calculator.planner.banksShort', 'банків')}
                      {estRssUsd !== null && ` · ${formatAmount(estRssUsd)}`}
                    </span>
                  )}
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {rssRows.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-center justify-between py-2 px-1"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center gap-2.5">
                        <img src={row.icon} alt="" className="w-5 h-5 object-contain flex-shrink-0" />
                        <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                          {row.label}
                        </span>
                      </div>
                      <span
                        className="font-mono text-sm font-semibold tabular-nums"
                        style={{ color: row.isGold ? 'var(--gold)' : 'var(--text-primary)' }}
                      >
                        {formatCompact(activeComp.rss[row.key])}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MODE 1: Speedups / Direct Gems Purchase Summary */}
            {plannerMode === 'target' && activeTargetScenario && (
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
                {safeOwnedDays > 0 && (
                  <div
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-lg border font-mono tabular-nums"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {t('calculator.planner.needToBuyDays', 'Потрібно докупити прискорів:')}
                    </span>
                    <span
                      className="font-semibold"
                      style={{ color: activeTargetScenario.deficitDaysRaw > 0 ? 'var(--gold)' : '#34d399' }}
                    >
                      {activeTargetScenario.deficitDaysRaw > 0
                        ? `${activeTargetScenario.deficitDaysRaw.toFixed(1)} ${uDays}`
                        : `0 ${uDays}`}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {payMethod === 'direct_gems'
                      ? t('calculator.planner.directGemsLabel', 'Напряму за сапфіри (Train Now)')
                      : safeOwnedDays > 0
                        ? t('calculator.planner.deficitSpeedupsTitle', 'Прискорювачі на докупку')
                        : t('calculator.planner.optimalSpeedupsTitle', 'Оптимальні прискорювачі')}
                  </span>
                  <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                    {formatCompact(targetDisplayedGems)} Gems
                    {estGemsUsd !== null && (
                      <span className="text-xs font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>
                        (~{formatAmount(estGemsUsd)})
                      </span>
                    )}
                  </span>
                </div>

                {payMethod === 'speedups' && targetDisplayedGems > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {STORE_SPEEDUPS.filter((sp) => (activeTargetScenario.optimalCounts[sp.id] || 0) > 0).map(
                      (sp) => (
                        <div
                          key={sp.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono text-xs tabular-nums"
                          style={{
                            background: 'var(--bg-base)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <img src={`/items/${sp.icon}`} alt="" className="w-4 h-4 object-contain" />
                          <span>{sp.label}</span>
                          <span style={{ color: 'var(--gold)' }}>
                            ×{activeTargetScenario.optimalCounts[sp.id].toLocaleString()}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {payMethod === 'direct_gems' && (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {t(
                      'calculator.planner.directGemsNote',
                      'Розрахунок прямого прискорення «Train Now» за сапфіри без купівлі прискорювачів (івент 120% не впливає на прямі сапфіри)'
                    )}
                  </p>
                )}

                {targetDisplayedGems <= 0 && safeOwnedDays > 0 && (
                  <div
                    className="flex items-center gap-2 text-xs px-3 py-2.5 rounded-xl border"
                    style={{
                      background: 'rgba(16, 185, 129, 0.08)',
                      borderColor: 'rgba(16, 185, 129, 0.25)',
                      color: '#34d399',
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                    <span>{t('calculator.planner.noGemsNeeded', 'Прискорювачів достатньо — докуповувати Gems не треба')}</span>
                  </div>
                )}

                {/* Direct 1-click actions to Gems Builder & Resources */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  {payMethod === 'speedups' && activeTargetScenario.optimalGems > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenGemsBuilder}
                      className="flex-1 h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                      style={{ background: 'var(--gold)', color: '#090d14' }}
                    >
                      <Gem className="w-4 h-4" strokeWidth={1.75} />
                      <span>{t('calculator.planner.fillGemsBuilderBtn', 'Заповнити Gems Builder')}</span>
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  )}

                  <Link
                    to="/resources"
                    className="flex-1 h-10 px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
                    style={{
                      background: 'var(--bg-base)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <PackageOpen className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                    <span>{t('calculator.shopBridge.buyRss', 'Купити ресурси')}</span>
                  </Link>
                </div>
              </div>
            )}

            {/* MODE 2: Resources CTA + Direct Gems equivalent */}
            {plannerMode === 'owned' && activeOwnedScenario && (
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>
                    {t('calculator.planner.directGemsEquivLabel', 'Еквівалент напряму за Gems:')}
                  </span>
                  <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                    {formatCompact(activeOwnedScenario.directGemsEquiv)} Gems
                  </span>
                </div>
                <Link
                  to="/resources"
                  className="w-full h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
                  style={{ background: 'var(--accent)', color: '#ffffff' }}
                >
                  <PackageOpen className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t('calculator.shopBridge.buyRss', 'Купити ресурси')}</span>
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT (desktop): Owned Speedups + Proportions + Castle Buildings */}
        <section className="lg:col-span-7 lg:order-2 space-y-6">
          {/* Card 0: Owned Speedups Input + Bag Sync */}
          <div
            className="rounded-2xl p-5 border flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <div className="flex-1 space-y-1.5">
              <label className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                {plannerMode === 'owned'
                  ? t('calculator.planner.ownedDaysRequiredLabel', 'Скільки у вас є прискорювачів (днів)')
                  : t('calculator.planner.ownedDaysOptionalLabel', 'У мене вже є прискорювачів (днів, необов’язково)')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={ownedDays}
                  onChange={(e) => setOwnedDays(e.target.value)}
                  placeholder={plannerMode === 'owned' ? '7000' : '0'}
                  className="lords-input w-full sm:w-44 h-10 px-3.5 font-mono text-sm tabular-nums"
                />
                {event120 && safeOwnedDays > 0 && (
                  <span className="text-xs font-mono tabular-nums whitespace-nowrap" style={{ color: '#34d399' }}>
                    = {(safeOwnedDays * 1.2).toFixed(0)} {uDays} (120%)
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handlePullFromBag}
              className="h-10 px-4 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap flex-shrink-0"
              style={{
                background: 'var(--bg-base)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <Clock className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <span>
                {bagDays > 0
                  ? t('calculator.planner.pullFromBagWithVal', {
                      days: bagDays.toFixed(1),
                      defaultValue: `Підтягнути із Сумки (${bagDays.toFixed(1)} дн)`,
                    })
                  : t('calculator.planner.openBagBtn', 'Заповнити в Сумці')}
              </span>
            </button>
          </div>

          {/* Card 1: Army Proportions */}
          <div
            className="rounded-2xl p-6 border space-y-5"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {plannerMode === 'owned'
                    ? t('calculator.planner.ratioHeading', 'Бажана пропорція трапки (співвідношення)')
                    : t('calculator.planner.armyHeading', 'Пропорція армії (у мільйонах)')}
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {plannerMode === 'owned'
                    ? t(
                        'calculator.planner.ratioHint',
                        'Введіть частки (напр. 4/4/4 для T4 та 10/10/10 для T2) — калькулятор розподілить ваші дні точно в цій пропорції'
                      )
                    : t('calculator.planner.armyHint', 'Наприклад: 4 = 4M військ, 0.5 = 500K')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'solo_2_6', label: '2 : 6' },
                  { id: 'trap_4_10', label: '4 : 10' },
                  { id: 'rally_6_15', label: '6 : 15' },
                ].map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => applyPreset(pr.id)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer"
                    style={{
                      background: 'var(--bg-base)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {pr.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleReset}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                  style={{
                    background: 'var(--bg-base)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t('calculator.reset', 'Скинути')}</span>
                </button>
              </div>
            </div>

            {/* Tier Rows */}
            <div className="space-y-4">
              {visibleTiers.map((tier) => (
                <div
                  key={tier}
                  className="rounded-xl p-4 border space-y-3"
                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {tier}
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {t('calculator.planner.subsidyShort', 'Субсидія %')}
                      </span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={subsidies[tier]}
                        onChange={(e) => updateSubsidy(tier, e.target.value)}
                        className="lords-input w-16 h-8 px-2 text-center font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {troopCols.map((col) => (
                      <div key={col.id} className="space-y-1">
                        <label className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {col.label} {plannerMode === 'target' ? '(M)' : ''}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="0"
                          value={armyM[tier]?.[col.id] ?? ''}
                          onChange={(e) => updateTroopM(tier, col.id, e.target.value)}
                          className="lords-input w-full h-10 px-3 font-mono text-sm tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowExtraTiers((prev) => !prev)}
              className="h-9 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              style={{
                background: 'var(--bg-base)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
            >
              {showExtraTiers ? (
                <>
                  <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t('calculator.planner.hideExtraTiers', 'Сховати T3 та T1')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t('calculator.planner.addExtraTiers', 'Додати T3 / T1')}</span>
                </>
              )}
            </button>
          </div>

          {/* Card 2: Castle Buildings (Manors vs Barracks) */}
          <div
            className="rounded-2xl p-6 border space-y-5"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <div
              className="flex items-center gap-2.5 pb-4 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Castle className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <div>
                <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {t('calculator.planner.castleHeading', 'Параметри замку: Казарми та Маєтки')}
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {t(
                    'calculator.planner.castleHint',
                    '1 маєток 25р = +20% швидкості. Кожна додаткова казарма додає вашу місткість 1 казарми замість -20% швидкості'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-end">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.planner.capPerBarrack', '1 казарма дає (військ)')}
                </label>
                <input
                  type="number"
                  min="100"
                  step="500"
                  value={capPerBarrack}
                  onChange={(e) => setCapPerBarrack(e.target.value)}
                  placeholder="13000"
                  className="lords-input w-full h-11 px-3 font-mono text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.planner.currentBarracks', 'Казарм зараз')}
                </label>
                <input
                  type="number"
                  min="1"
                  max="16"
                  value={currentBarracks}
                  onChange={(e) => setCurrentBarracks(e.target.value)}
                  placeholder="1"
                  className="lords-input w-full h-11 px-3 font-mono text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.planner.currentManors', 'Маєтків 25р зараз')}
                </label>
                <input
                  type="number"
                  min="0"
                  max="16"
                  value={currentManors}
                  onChange={(e) => setCurrentManors(e.target.value)}
                  placeholder="15"
                  className="lords-input w-full h-11 px-3 font-mono text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.train.speed', 'Швидкість тренування (%)')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={trainSpeed}
                  onChange={(e) => setTrainSpeed(e.target.value)}
                  placeholder="700"
                  className="lords-input w-full h-11 px-3 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Quiet rebuild cost notice */}
            <div
              className="p-3.5 rounded-xl border flex items-start gap-2.5"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
            >
              <Info
                className="w-4 h-4 flex-shrink-0 mt-0.5"
                strokeWidth={1.75}
                style={{ color: 'var(--gold)' }}
              />
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {t(
                  'calculator.planner.rebuildNotice',
                  'Враховуйте витрати на перебудову будівель до 25 рівня (+1 Золотий Молот = 2,000 Gems за кожну): Казарма ≈ 9 дн, Маєток ≈ 4.5 дн, Лікарня ≈ 2.5 дн (залежить від вашої швидкості будівництва). Перебудова окупається лише на великих обсягах тренування (від 300 днів або більше).'
                )}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Comparison Table: Mode 1 (Target Army -> Gems) */}
      {plannerMode === 'target' && targetOpt.scenarios.length > 0 && (
        <section
          className="rounded-2xl border overflow-hidden"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <div
            className="px-6 py-4 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t('calculator.planner.tableTitle', 'Порівняння: Маєтки vs Казарми (ціна в Gems)')}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t(
                  'calculator.planner.tableSubtitle',
                  'Натисніть на будь-який рядок, щоб побачити точний набір прискорювачів і передати його в Gems Builder'
                )}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                className="border-b"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <tr>
                  <th className="py-3 px-4 font-medium">{t('calculator.planner.colSetup', 'Схема')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colSpeed', 'Швидкість')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colBatch', '1 пачка')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colBatchTime', 'Час пачки')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colDirectGems', 'Напряму Gems')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colOptimal', 'Прискори (Gems)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {targetOpt.scenarios.map((sc) => {
                  const isBest = targetOpt.bestScenario && sc.barracks === targetOpt.bestScenario.barracks;
                  const isSelected = activeTargetScenario && sc.barracks === activeTargetScenario.barracks;
                  const diffFromBest = targetOpt.bestScenario
                    ? sc.rankingGems - targetOpt.bestScenario.rankingGems
                    : 0;

                  return (
                    <tr
                      key={sc.barracks}
                      onClick={() => setSelectedBarracks(sc.barracks)}
                      className="cursor-pointer transition-colors duration-150"
                      style={{
                        background: isSelected ? 'var(--accent-muted)' : 'transparent',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {sc.barracks} {t('calculator.planner.barrackShort', 'каз.')} · {sc.manors}{' '}
                            {t('calculator.planner.manorShort', 'маєт.')}
                          </span>
                          {sc.isCurrent && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                              style={{
                                background: 'var(--bg-base)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {t('calculator.planner.currentTag', 'Зараз')}
                            </span>
                          )}
                          {isBest && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border"
                              style={{
                                background: 'rgba(16, 185, 129, 0.12)',
                                borderColor: 'rgba(16, 185, 129, 0.3)',
                                color: '#34d399',
                              }}
                            >
                              <Check className="w-3 h-3" strokeWidth={2} />
                              <span>{t('calculator.planner.bestTag', 'Топ')}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {sc.speed}%
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {sc.batchSize.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatTime(sc.primaryBatchSecs)}
                        <span className="text-[10px] ml-1" style={{ color: 'var(--text-muted)' }}>
                          ({sc.primaryTier})
                        </span>
                      </td>
                      <td
                        className="py-3 px-4 font-mono text-right tabular-nums"
                        style={{ color: payMethod === 'direct_gems' ? 'var(--gold)' : 'var(--text-muted)' }}
                      >
                        {formatCompact(sc.directGems)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums">
                        <div className="font-semibold" style={{ color: isBest ? '#34d399' : 'var(--gold)' }}>
                          {formatCompact(sc.optimalGems)}
                        </div>
                        {diffFromBest > 0 && (
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            +{formatCompact(diffFromBest)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Comparison Table: Mode 2 (Owned Days -> Max Army & Might) */}
      {plannerMode === 'owned' && ownedOpt.scenarios.length > 0 && (
        <section
          className="rounded-2xl border overflow-hidden"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <div
            className="px-6 py-4 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t('calculator.planner.ownedTableTitle', 'Порівняння: скільки армії вийде з ваших прискорів')}
              </h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t(
                  'calculator.planner.ownedTableSubtitle',
                  'Натисніть на рядок, щоб переглянути детальний склад трапки та потрібні ресурси для цієї схеми'
                )}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                className="border-b"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <tr>
                  <th className="py-3 px-4 font-medium">{t('calculator.planner.colSetup', 'Схема')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colSpeed', 'Швидкість')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colBatchTime', 'Час пачки')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colArmyOut', 'Всього армії')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.train.mightGain', 'Приріст міці')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t('calculator.planner.colBanks', 'Банків 44444')}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {ownedOpt.scenarios.map((sc) => {
                  const isBest = ownedOpt.bestScenario && sc.barracks === ownedOpt.bestScenario.barracks;
                  const isSelected = activeOwnedScenario && sc.barracks === activeOwnedScenario.barracks;
                  const lossVsBest = ownedOpt.bestScenario ? ownedOpt.bestScenario.totalUnits - sc.totalUnits : 0;

                  return (
                    <tr
                      key={sc.barracks}
                      onClick={() => setSelectedBarracks(sc.barracks)}
                      className="cursor-pointer transition-colors duration-150"
                      style={{
                        background: isSelected ? 'var(--accent-muted)' : 'transparent',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {sc.barracks} {t('calculator.planner.barrackShort', 'каз.')} · {sc.manors}{' '}
                            {t('calculator.planner.manorShort', 'маєт.')}
                          </span>
                          {sc.isCurrent && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                              style={{
                                background: 'var(--bg-base)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {t('calculator.planner.currentTag', 'Зараз')}
                            </span>
                          )}
                          {isBest && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border"
                              style={{
                                background: 'rgba(16, 185, 129, 0.12)',
                                borderColor: 'rgba(16, 185, 129, 0.3)',
                                color: '#34d399',
                              }}
                            >
                              <Check className="w-3 h-3" strokeWidth={2} />
                              <span>{t('calculator.planner.bestTag', 'Топ')}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {sc.speed}%
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatTime(sc.primaryBatchSecs)}
                        <span className="text-[10px] ml-1" style={{ color: 'var(--text-muted)' }}>
                          ({sc.primaryTier})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums">
                        <div className="font-semibold" style={{ color: isBest ? '#34d399' : 'var(--text-primary)' }}>
                          {formatCompact(sc.totalUnits)}
                        </div>
                        {lossVsBest > 0 && (
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            -{formatCompact(lossVsBest)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: '#34d399' }}>
                        +{formatCompact(sc.totalMight)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums" style={{ color: 'var(--gold)' }}>
                        ~{Math.ceil(sc.banks44444)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

export default ArmyPlannerTab;
