import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Moon,
  Clock,
  RefreshCw,
  RotateCcw,
  Gem,
  PackageOpen,
  ArrowRight,
  Swords,
  Castle,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ArmyPlannerTab from '../components/calculator/ArmyPlannerTab';
import { minSpeedupCombo } from '../utils/armyOptimizer';

// ==========================================
// ОФІЦІЙНІ КОНСТАНТИ LORDS MOBILE (IGG + D-CLM)
// ==========================================
const TROOP_TIERS = {
  T1: { time: 15, might: 2, rss: 50, gold: 0, maxSub: 40 },
  T2: { time: 30, might: 8, rss: 100, gold: 5, maxSub: 40 },
  T3: { time: 60, might: 24, rss: 150, gold: 10, maxSub: 30 },
  T4: { time: 120, might: 36, rss: 1000, gold: 500, maxSub: 30 },
};

// Маска витрат ресурсів по типу військ: food, stone, wood, ore
const TROOP_TYPE_MASK = {
  inf: { food: 1, stone: 0, wood: 1, ore: 1 }, // Піхота (без каменю)
  rng: { food: 1, stone: 1, wood: 1, ore: 0 }, // Лучники (без руди)
  cav: { food: 1, stone: 1, wood: 0, ore: 1 }, // Кавалерія (без дерева)
  siege: { food: 1, stone: 1, wood: 1, ore: 1 }, // Осада (всі 4 ресурси)
};

// Місячний Цех (Luminous Gear — T5) — формули без змін
const T5_BASE_TIME = 120;
const T5_LUNITE = 100;
const T5_RSS = 100;
const T5_GOLD = 50;
const T5_MIGHT = 12;
const GEM_FACTOR_TIME = 1.01855;
const GEM_FACTOR_LUNITE = 5.5;

// Офіційна крива IGG (baobing) для вартості прискорення в Gems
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

function calcIggTimeGems(seconds) {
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

const SPEEDUP_ITEMS = [
  { m: 1, labelKey: '1', unit: 'm' },
  { m: 5, labelKey: '5', unit: 'm' },
  { m: 10, labelKey: '10', unit: 'm' },
  { m: 15, labelKey: '15', unit: 'm' },
  { m: 30, labelKey: '30', unit: 'm' },
  { m: 60, labelKey: '60', unit: 'm', icon: 's60m.png' },
  { m: 180, labelKey: '3', unit: 'h', icon: 's3h.png', tier: 'mid' },
  { m: 480, labelKey: '8', unit: 'h', icon: 's8h.png', tier: 'mid' },
  { m: 900, labelKey: '15', unit: 'h', icon: 's15h.png', tier: 'mid' },
  { m: 1440, labelKey: '24', unit: 'h', icon: 's24h.png', tier: 'mid' },
  { m: 4320, labelKey: '3', unit: 'd', icon: 's3d.png', tier: 'high' },
  { m: 10080, labelKey: '7', unit: 'd', icon: 's7d.png', tier: 'high' },
  { m: 43200, labelKey: '30', unit: 'd', icon: 's30d.png', tier: 'high' },
];

const INITIAL_BAG = SPEEDUP_ITEMS.reduce((acc, item) => {
  acc[item.m] = '';
  return acc;
}, {});

function formatCompact(num) {
  const n = Math.round(num);
  if (!n || n <= 0) return '0';
  if (n >= 1e9) return `${(n / 1e9).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

function readStored(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

const Calculator = () => {
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState('train');

  // Синхронізовані між Казармою і Конвертером налаштування
  const [trainSpeed, setTrainSpeed] = useState(() => readStored('lt_calc_train_speed', '350'));
  const [subsidy, setSubsidy] = useState(() => readStored('lt_calc_train_subsidy', '0'));
  const [event120, setEvent120] = useState(false);

  // T1–T4 Казарма
  const [trainAmount, setTrainAmount] = useState('');
  const [trainTier, setTrainTier] = useState('T4');
  const [trainType, setTrainType] = useState('inf');

  // T5 Місячний Цех
  const [t5Mode, setT5Mode] = useState('speed');
  const [t5Amount, setT5Amount] = useState('');
  const [t5Speed, setT5Speed] = useState(() => readStored('lt_calc_t5_speed', '104'));
  const [t5HasLunite, setT5HasLunite] = useState(false);

  // Сумка прискорювачів
  const [bag, setBag] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('lt_calc_bag') || '{}');
      return { ...INITIAL_BAG, ...saved };
    } catch {
      return INITIAL_BAG;
    }
  });

  // Конвертер: Дні -> Війська
  const [convDays, setConvDays] = useState('30');
  const [convTier, setConvTier] = useState('T4');
  const [convType, setConvType] = useState('inf');

  // Тригер перенесення днів із Сумки в Пропорцію армії
  const [plannerBagTrigger, setPlannerBagTrigger] = useState(null);

  // Автозбереження в localStorage
  useEffect(() => {
    try {
      localStorage.setItem('lt_calc_train_speed', trainSpeed);
    } catch {}
  }, [trainSpeed]);

  useEffect(() => {
    try {
      localStorage.setItem('lt_calc_train_subsidy', subsidy);
    } catch {}
  }, [subsidy]);

  useEffect(() => {
    try {
      localStorage.setItem('lt_calc_t5_speed', t5Speed);
    } catch {}
  }, [t5Speed]);

  useEffect(() => {
    try {
      const nonEmpty = {};
      Object.entries(bag).forEach(([k, v]) => {
        if (parseInt(v, 10) > 0) nonEmpty[k] = v;
      });
      localStorage.setItem('lt_calc_bag', JSON.stringify(nonEmpty));
    } catch {}
  }, [bag]);

  const uD = t('calculator.units.d', 'д');
  const uH = t('calculator.units.h', 'г');
  const uM = t('calculator.units.m', 'хв');
  const uS = t('calculator.units.s', 'с');
  const uDays = t('calculator.units.daysShort', 'дн');

  const formatTime = (seconds) => {
    const total = Math.ceil(seconds || 0);
    if (total <= 0) return `0${uD} 0${uH} 0${uM}`;
    if (total < 60) return `${total}${uS}`;
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (d > 0) return `${d}${uD} ${h}${uH} ${m}${uM}`;
    if (h > 0) return `${h}${uH} ${m}${uM}`;
    return s > 0 ? `${m}${uM} ${s}${uS}` : `${m}${uM}`;
  };

  const handleSubsidyChange = (raw) => {
    if (raw === '') {
      setSubsidy('');
      return;
    }
    const num = parseFloat(raw);
    if (Number.isNaN(num)) return;
    if (num < 0) setSubsidy('0');
    else if (num > 100) setSubsidy('100');
    else setSubsidy(raw);
  };

  const clampedSubsidy = Math.min(100, Math.max(0, parseFloat(subsidy) || 0));
  const safeTrainSpeed = Math.max(0, parseFloat(trainSpeed) || 0);

  // 1. Розрахунки T1–T4
  const trainCalc = useMemo(() => {
    const amount = Math.max(0, parseFloat(trainAmount) || 0);
    const tier = TROOP_TIERS[trainTier];
    const mask = TROOP_TYPE_MASK[trainType];
    const costMult = 1 - clampedSubsidy / 100;
    const secs = amount > 0 ? (tier.time * amount) / (1 + safeTrainSpeed / 100) : 0;
    const effectiveSpeedupSecs = event120 ? secs / 1.2 : secs;
    const days = effectiveSpeedupSecs / 86400;
    const rawDays = secs / 86400;
    const might = amount * tier.might;
    const gems = event120 ? minSpeedupCombo(secs, true).gems : calcIggTimeGems(secs);
    const rss = {
      food: amount * tier.rss * mask.food * costMult,
      stone: amount * tier.rss * mask.stone * costMult,
      wood: amount * tier.rss * mask.wood * costMult,
      ore: amount * tier.rss * mask.ore * costMult,
      gold: amount * tier.gold * costMult,
    };
    const maxRss = Math.max(rss.food, rss.stone, rss.wood, rss.ore, rss.gold);
    return { amount, tier, mask, secs, effectiveSpeedupSecs, days, rawDays, might, gems, rss, maxRss };
  }, [trainAmount, trainTier, trainType, safeTrainSpeed, clampedSubsidy, event120]);

  // 2. Розрахунки T5 (формули 1-в-1 з D-CLM js.js)
  const t5Calc = useMemo(() => {
    const amount = Math.max(0, parseFloat(t5Amount) || 0);
    const speed = Math.max(0, parseFloat(t5Speed) || 0);
    const secs = amount > 0 ? (amount * T5_BASE_TIME) / (1 + speed / 100) : 0;
    const days = secs / 86400;
    const might = amount * T5_MIGHT;
    const lunite = amount * T5_LUNITE;
    const rss = {
      food: amount * T5_RSS,
      stone: amount * T5_RSS,
      wood: amount * T5_RSS,
      ore: amount * T5_RSS,
      gold: amount * T5_GOLD,
    };
    const timeGems = amount > 0 ? Math.ceil(Math.ceil(secs / 60) * GEM_FACTOR_TIME) : 0;
    const luniteGems =
      amount > 0 && !t5HasLunite ? Math.ceil((lunite / 1000) * GEM_FACTOR_LUNITE) : 0;
    const totalGems = timeGems + luniteGems;
    const maxRss = Math.max(rss.food, rss.gold);
    return { amount, secs, days, might, lunite, rss, timeGems, luniteGems, totalGems, maxRss };
  }, [t5Amount, t5Speed, t5HasLunite]);

  // 3. Розрахунки Сумки
  const bagCalc = useMemo(() => {
    const totalMins = SPEEDUP_ITEMS.reduce(
      (sum, item) => sum + item.m * Math.max(0, parseInt(bag[item.m], 10) || 0),
      0
    );
    const d = Math.floor(totalMins / 1440);
    const h = Math.floor((totalMins % 1440) / 60);
    const m = totalMins % 60;
    const decDays = totalMins / 1440;
    return { totalMins, d, h, m, decDays };
  }, [bag]);

  // 4. Розрахунки Конвертера
  const convCalc = useMemo(() => {
    const days = Math.max(0, parseFloat(convDays) || 0);
    const effectiveDays = event120 ? days * 1.2 : days;
    const tier = TROOP_TIERS[convTier];
    const mask = TROOP_TYPE_MASK[convType];
    const costMult = 1 - clampedSubsidy / 100;
    const units = effectiveDays > 0 ? Math.floor((effectiveDays * 86400 * (1 + safeTrainSpeed / 100)) / tier.time) : 0;
    const might = units * tier.might;
    const gems = days > 0 ? Math.ceil(days * 1500) : 0;
    const rss = {
      food: units * tier.rss * mask.food * costMult,
      stone: units * tier.rss * mask.stone * costMult,
      wood: units * tier.rss * mask.wood * costMult,
      ore: units * tier.rss * mask.ore * costMult,
      gold: units * tier.gold * costMult,
    };
    const maxRss = Math.max(rss.food, rss.stone, rss.wood, rss.ore, rss.gold);
    return { days, effectiveDays, tier, mask, units, might, gems, rss, maxRss };
  }, [convDays, convTier, convType, safeTrainSpeed, clampedSubsidy, event120]);

  const handleTransferBag = () => {
    if (bagCalc.decDays > 0) {
      setConvDays(bagCalc.decDays.toFixed(2));
    }
    setActiveTab('convert');
  };

  const handleTransferBagToPlanner = () => {
    if (bagCalc.decDays > 0) {
      setPlannerBagTrigger({ days: bagCalc.decDays, ts: Date.now() });
    }
    setActiveTab('planner');
  };

  const tabs = [
    { id: 'train', label: t('calculator.tabs.train', 'Т1–Т4 Казарма'), icon: Shield },
    { id: 't5', label: t('calculator.tabs.t5', 'Т5 Цех'), icon: Moon },
    { id: 'speedups', label: t('calculator.tabs.speedups', 'Сумка'), icon: Clock },
    { id: 'convert', label: t('calculator.tabs.convert', 'Конвертер'), icon: RefreshCw },
    { id: 'planner', label: t('calculator.tabs.planner', 'Пропорція та Казарми'), icon: Castle },
  ];

  const troopTypes = [
    { id: 'inf', label: t('calculator.types.inf', 'Піхота') },
    { id: 'rng', label: t('calculator.types.rng', 'Лучники') },
    { id: 'cav', label: t('calculator.types.cav', 'Кавалерія') },
    { id: 'siege', label: t('calculator.types.siege', 'Осада') },
  ];

  const renderResourceRows = (rss, mask, tierGold) => {
    const rows = [
      { key: 'food', label: t('calculator.results.food', 'Їжа'), icon: '/items/f60.png', unused: mask ? mask.food === 0 : false },
      { key: 'stone', label: t('calculator.results.stone', 'Камінь'), icon: '/items/s15.png', unused: mask ? mask.stone === 0 : false },
      { key: 'wood', label: t('calculator.results.wood', 'Дерево'), icon: '/items/w15.png', unused: mask ? mask.wood === 0 : false },
      { key: 'ore', label: t('calculator.results.ore', 'Руда'), icon: '/items/o15.png', unused: mask ? mask.ore === 0 : false },
      { key: 'gold', label: t('calculator.results.gold', 'Золото'), icon: '/items/g6.png', unused: tierGold === 0, isGold: true },
    ];

    return (
      <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
        {rows.map((row) => (
          <div
            key={row.key}
            className={`flex items-center justify-between py-2.5 px-1 ${row.unused ? 'opacity-40' : ''}`}
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={row.icon}
                alt=""
                className="w-5 h-5 object-contain flex-shrink-0"
              />
              <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {row.label}
              </span>
            </div>
            <div className="text-right">
              {row.unused ? (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {t('calculator.train.notUsed', 'Не витрачається')}
                </span>
              ) : (
                <span
                  className="font-mono text-sm font-semibold tabular-nums"
                  style={{ color: row.isGold ? 'var(--gold)' : 'var(--text-primary)' }}
                >
                  {formatCompact(rss[row.key])}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderShopBridge = (maxRss, showGemsCta = true) => {
    const banksExact = maxRss > 0 ? maxRss / 4e9 : 0;
    const banksLabel =
      banksExact >= 1
        ? `${Math.ceil(banksExact)}`
        : banksExact > 0
          ? banksExact.toFixed(2)
          : null;

    return (
      <div
        className="rounded-2xl p-5 border space-y-3"
        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
      >
        <div className="space-y-1">
          <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {t('calculator.shopBridge.title', 'Потрібні ресурси чи сапфіри для цього плану?')}
          </div>
          {banksLabel && (
            <div className="text-xs font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {t('calculator.shopBridge.banksApprox', 'Орієнтовно банків 4/4/4/4/4:')}{' '}
              <span style={{ color: 'var(--gold)' }}>{banksLabel}</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/resources"
            className="flex-1 min-w-[140px] h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
            style={{ background: 'var(--accent)', color: '#ffffff' }}
          >
            <PackageOpen className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('calculator.shopBridge.buyRss', 'Купити ресурси')}</span>
          </Link>
          {showGemsCta && (
            <Link
              to="/gems-builder"
              className="flex-1 min-w-[140px] h-10 px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150"
              style={{
                background: 'var(--bg-base)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <Gem className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <span>{t('calculator.shopBridge.buyGems', 'Купити сапфіри')}</span>
            </Link>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="relative pb-20 pt-4 sm:pt-6">
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[260px] z-0 opacity-65"
      />

      <div className="relative z-10 max-w-6xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] mb-2"
              style={{ color: 'var(--text-primary)' }}
            >
              {t('calculator.title', 'Військовий калькулятор')}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t(
                'calculator.subtitle',
                'Точний розрахунок тренування T1–T4, крафту T5, сумки прискорювачів і конвертації днів'
              )}
            </p>
          </div>
        </header>

        {/* Segmented Tabs Bar */}
        <div
          className="inline-flex flex-wrap gap-1 p-1.5 rounded-2xl border w-full sm:w-auto"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          role="tablist"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className="flex-1 sm:flex-initial h-10 px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                style={
                  isActive
                    ? { background: 'var(--accent)', color: '#ffffff' }
                    : { background: 'transparent', color: 'var(--text-secondary)' }
                }
              >
                <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ========================================= */}
        {/* TAB 1: T1–T4 КАЗАРМА                      */}
        {/* ========================================= */}
        {activeTab === 'train' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Inputs (right on desktop, top on mobile) */}
            <section
              className="lg:col-span-7 lg:order-2 rounded-2xl p-6 border space-y-6"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <div
                className="flex items-center justify-between gap-3 pb-4 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <Shield className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t('calculator.train.heading', 'Тренування військ T1–T4')}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEvent120((prev) => !prev)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap"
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
                    <span>120%</span>
                    <span className="font-mono text-[10px] opacity-80">{event120 ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrainAmount('')}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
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

              {/* Tier selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.train.tier', 'Рівень військ (Tier)')}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['T1', 'T2', 'T3', 'T4']).map((tierKey) => {
                    const active = trainTier === tierKey;
                    return (
                      <button
                        key={tierKey}
                        type="button"
                        onClick={() => setTrainTier(tierKey)}
                        className="h-10 rounded-xl border text-sm font-mono font-semibold transition-colors duration-150 cursor-pointer"
                        style={
                          active
                            ? { background: 'var(--accent)', borderColor: 'var(--border-accent)', color: '#ffffff' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                        }
                      >
                        {tierKey}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Troop Type selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.train.troopType', 'Тип військ')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {troopTypes.map((tp) => {
                    const active = trainType === tp.id;
                    return (
                      <button
                        key={tp.id}
                        type="button"
                        onClick={() => setTrainType(tp.id)}
                        className="h-10 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors duration-150 cursor-pointer"
                        style={
                          active
                            ? {
                                background: 'var(--accent-muted)',
                                borderColor: 'var(--border-accent)',
                                color: 'var(--text-primary)',
                              }
                            : {
                                background: 'var(--bg-base)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {tp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Amount + Speed + Subsidy */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="sm:col-span-1 space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.amount', 'Кількість військ')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={trainAmount}
                    onChange={(e) => setTrainAmount(e.target.value)}
                    placeholder="100000"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-1 space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.speed', 'Швидкість тренування (%)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={trainSpeed}
                    onChange={(e) => setTrainSpeed(e.target.value)}
                    placeholder="350"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label className="block text-xs font-medium whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {t('calculator.train.subsidy', 'Субсидія ресурсів (%)')}
                    </label>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {[0, 30, 40].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSubsidy(String(preset))}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer"
                          style={
                            clampedSubsidy === preset
                              ? { background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.4)', color: 'var(--gold)' }
                              : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
                          }
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={subsidy}
                    onChange={(e) => handleSubsidyChange(e.target.value)}
                    placeholder="0"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* Live Results (left on desktop, below inputs on mobile) */}
            <aside className="lg:col-span-5 lg:order-1 space-y-4 lg:sticky lg:top-24">
              <div
                className="rounded-2xl p-6 border space-y-5"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      {event120
                        ? t('calculator.train.speedupsWith120', 'Потрібно прискорювачів (івент 120%)')
                        : t('calculator.train.time', 'Час тренування')}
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
                    {formatTime(trainCalc.effectiveSpeedupSecs)}
                  </div>
                  <div className="text-xs font-mono tabular-nums mt-1" style={{ color: 'var(--text-muted)' }}>
                    {trainCalc.days.toFixed(2)} {uDays}
                    {event120 && trainCalc.rawDays > 0 && (
                      <span className="ml-2">
                        ({t('calculator.train.time', 'Час тренування')}: {trainCalc.rawDays.toFixed(2)} {uDays})
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="grid grid-cols-2 gap-3 pt-4 border-t"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="rounded-xl p-3 border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      {t('calculator.train.mightGain', 'Приріст міці')}
                    </div>
                    <div className="font-mono text-base font-semibold tabular-nums" style={{ color: '#34d399' }}>
                      +{formatCompact(trainCalc.might)}
                    </div>
                  </div>
                  <div
                    className="rounded-xl p-3 border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      {t('calculator.train.gemsApprox', 'Прискорення за Gems')}
                    </div>
                    <div className="font-mono text-base font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                      {trainCalc.gems.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.resources', 'Потрібні ресурси')}
                  </div>
                  {renderResourceRows(trainCalc.rss, trainCalc.mask, trainCalc.tier.gold)}
                </div>
              </div>

              {renderShopBridge(trainCalc.maxRss, true)}
            </aside>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 2: T5 МІСЯЧНИЙ ЦЕХ (ФОРМУЛИ БЕЗ ЗМІН) */}
        {/* ========================================= */}
        {activeTab === 't5' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              className="lg:col-span-7 lg:order-2 rounded-2xl p-6 border space-y-6"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <div
                className="flex items-center justify-between gap-3 pb-4 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t('calculator.t5.heading', 'Місячний Цех (Luminous Gear)')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setT5Amount('');
                    setT5HasLunite(false);
                  }}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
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

              {/* Sub-mode switcher */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
              >
                <button
                  type="button"
                  onClick={() => setT5Mode('speed')}
                  className="h-9 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={
                    t5Mode === 'speed'
                      ? { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }
                      : { background: 'transparent', color: 'var(--text-secondary)' }
                  }
                >
                  {t('calculator.t5.modeSpeed', 'За прискорювачі')}
                </button>
                <button
                  type="button"
                  onClick={() => setT5Mode('gems')}
                  className="h-9 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer"
                  style={
                    t5Mode === 'gems'
                      ? { background: 'var(--gold-muted)', color: 'var(--gold)', border: '1px solid rgba(245, 158, 11, 0.35)' }
                      : { background: 'transparent', color: 'var(--text-secondary)' }
                  }
                >
                  {t('calculator.t5.modeGems', 'За сапфіри')}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.t5.amount', 'Кількість амуніції T5')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={t5Amount}
                    onChange={(e) => setT5Amount(e.target.value)}
                    placeholder="10000"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.t5.speed', 'Швидкість крафту (%)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={t5Speed}
                    onChange={(e) => setT5Speed(e.target.value)}
                    placeholder="104"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              {t5Mode === 'gems' && (
                <label
                  className="flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer select-none"
                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                >
                  <input
                    type="checkbox"
                    checked={t5HasLunite}
                    onChange={(e) => setT5HasLunite(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-500 cursor-pointer flex-shrink-0"
                  />
                  <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {t('calculator.t5.hasLunite', 'У мене вже є Луніт (плачу лише за час)')}
                  </span>
                </label>
              )}
            </section>

            <aside className="lg:col-span-5 lg:order-1 space-y-4 lg:sticky lg:top-24">
              <div
                className="rounded-2xl p-6 border space-y-5"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                {t5Mode === 'speed' ? (
                  <>
                    <div>
                      <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                        {t('calculator.t5.timeNeeded', 'Потрібно часу')}
                      </div>
                      <div
                        className="text-3xl font-semibold font-mono tabular-nums tracking-[-0.02em]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {formatTime(t5Calc.secs)}
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums mt-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>
                          {t5Calc.days.toFixed(2)} {uDays}
                        </span>
                        <span style={{ color: '#34d399' }}>+{formatCompact(t5Calc.might)} Might</span>
                      </div>
                    </div>

                    <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div
                        className="flex items-center justify-between py-2.5 px-3 rounded-xl border mb-2"
                        style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.3)' }}
                      >
                        <span className="text-sm font-medium" style={{ color: 'var(--gold)' }}>
                          {t('calculator.t5.lunite', 'Луніт')}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                          {formatCompact(t5Calc.lunite)}
                        </span>
                      </div>
                      {renderResourceRows(t5Calc.rss, null, T5_GOLD)}
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                        {t('calculator.t5.totalGems', 'Загальна ціна в Gems')}
                      </div>
                      <div
                        className="text-3xl font-semibold font-mono tabular-nums tracking-[-0.02em] flex items-center gap-2"
                        style={{ color: 'var(--gold)' }}
                      >
                        <span>{t5Calc.totalGems.toLocaleString()}</span>
                        <Gem className="w-6 h-6" strokeWidth={1.75} />
                      </div>
                    </div>

                    <div
                      className="grid grid-cols-3 gap-2.5 pt-4 border-t"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div
                        className="rounded-xl p-3 border"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          {t('calculator.t5.forTime', 'За час')}
                        </div>
                        <div className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {t5Calc.timeGems.toLocaleString()}
                        </div>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          {t('calculator.t5.forLunite', 'За Луніт')}
                        </div>
                        <div className="font-mono text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {t5Calc.luniteGems.toLocaleString()}
                        </div>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                      >
                        <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          {t('calculator.train.mightGain', 'Приріст міці')}
                        </div>
                        <div className="font-mono text-sm font-semibold tabular-nums" style={{ color: '#34d399' }}>
                          +{formatCompact(t5Calc.might)}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {renderShopBridge(t5Mode === 'speed' ? t5Calc.maxRss : 0, true)}
            </aside>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 3: СУМКА ПРИСКОРЮВАЧІВ                */}
        {/* ========================================= */}
        {activeTab === 'speedups' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              className="lg:col-span-8 lg:order-2 rounded-2xl p-6 border space-y-5"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <div
                className="flex items-center justify-between gap-3 pb-4 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t('calculator.speedups.heading', 'Сумка прискорювачів')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBag(INITIAL_BAG)}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  style={{
                    background: 'var(--bg-base)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{t('calculator.speedups.clear', 'Очистити')}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SPEEDUP_ITEMS.map((item) => {
                  const unitLbl = item.unit === 'd' ? uD : item.unit === 'h' ? uH : uM;
                  const hasVal = parseInt(bag[item.m], 10) > 0;
                  return (
                    <div
                      key={item.m}
                      className="flex items-center justify-between gap-2 p-2.5 pl-3 rounded-xl border transition-colors"
                      style={{
                        background: 'var(--bg-base)',
                        borderColor: hasVal
                          ? item.tier === 'high'
                            ? 'rgba(245, 158, 11, 0.4)'
                            : 'var(--border-strong)'
                          : 'var(--border-default)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.icon ? (
                          <img src={`/items/${item.icon}`} alt="" className="w-5 h-5 object-contain flex-shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
                        )}
                        <span
                          className="text-xs font-mono font-medium whitespace-nowrap"
                          style={{ color: item.tier === 'high' ? 'var(--gold)' : 'var(--text-secondary)' }}
                        >
                          {item.labelKey} {unitLbl}
                        </span>
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={bag[item.m]}
                        onChange={(e) => setBag((prev) => ({ ...prev, [item.m]: e.target.value }))}
                        placeholder="0"
                        className="lords-input w-16 h-9 px-2 text-center font-mono text-sm tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <aside className="lg:col-span-4 lg:order-1 space-y-4 lg:sticky lg:top-24">
              <div
                className="rounded-2xl p-6 border space-y-5"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div>
                  <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    {t('calculator.speedups.total', 'Загальний час у сумці')}
                  </div>
                  <div
                    className="text-3xl font-semibold font-mono tabular-nums tracking-[-0.02em]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {bagCalc.d}{uD} {bagCalc.h}{uH} {bagCalc.m}{uM}
                  </div>
                  <div className="text-xs font-mono tabular-nums mt-1" style={{ color: 'var(--text-muted)' }}>
                    {bagCalc.decDays.toFixed(2)} {uDays}
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleTransferBagToPlanner}
                    disabled={bagCalc.totalMins <= 0}
                    className="w-full h-11 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    style={{ background: 'var(--accent)', color: '#ffffff' }}
                  >
                    <span>{t('calculator.speedups.transferPlannerBtn', 'Перенести в Пропорцію армії')}</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    onClick={handleTransferBag}
                    disabled={bagCalc.totalMins <= 0}
                    className="w-full h-10 px-4 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    style={{
                      background: 'var(--bg-base)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span>{t('calculator.speedups.transferBtn', 'Перенести дні в Конвертер')}</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 4: КОНВЕРТЕР (ДНІ -> ВІЙСЬКА)         */}
        {/* ========================================= */}
        {activeTab === 'convert' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              className="lg:col-span-7 lg:order-2 rounded-2xl p-6 border space-y-6"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <div
                className="flex items-center justify-between gap-3 pb-4 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <RefreshCw className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                  <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t('calculator.convert.heading', 'Конвертер: дні у війська')}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEvent120((prev) => !prev)}
                    className="h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap"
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
                    <span>120%</span>
                    <span className="font-mono text-[10px] opacity-80">{event120 ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConvDays('')}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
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

              {/* Tier selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.train.tier', 'Рівень військ (Tier)')}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['T1', 'T2', 'T3', 'T4']).map((tierKey) => {
                    const active = convTier === tierKey;
                    return (
                      <button
                        key={tierKey}
                        type="button"
                        onClick={() => setConvTier(tierKey)}
                        className="h-10 rounded-xl border text-sm font-mono font-semibold transition-colors duration-150 cursor-pointer"
                        style={
                          active
                            ? { background: 'var(--accent)', borderColor: 'var(--border-accent)', color: '#ffffff' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                        }
                      >
                        {tierKey}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Troop Type selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {t('calculator.train.troopType', 'Тип військ')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {troopTypes.map((tp) => {
                    const active = convType === tp.id;
                    return (
                      <button
                        key={tp.id}
                        type="button"
                        onClick={() => setConvType(tp.id)}
                        className="h-10 px-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors duration-150 cursor-pointer"
                        style={
                          active
                            ? {
                                background: 'var(--accent-muted)',
                                borderColor: 'var(--border-accent)',
                                color: 'var(--text-primary)',
                              }
                            : {
                                background: 'var(--bg-base)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {tp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Days + Speed + Subsidy */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.convert.days', 'Є прискорювачів (днів)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={convDays}
                    onChange={(e) => setConvDays(e.target.value)}
                    placeholder="30"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.speed', 'Швидкість тренування (%)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={trainSpeed}
                    onChange={(e) => setTrainSpeed(e.target.value)}
                    placeholder="350"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {t('calculator.train.subsidy', 'Субсидія ресурсів (%)')}
                    </label>
                    <div className="flex items-center gap-1">
                      {[0, 30, 40].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSubsidy(String(preset))}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer"
                          style={
                            clampedSubsidy === preset
                              ? { background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.4)', color: 'var(--gold)' }
                              : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
                          }
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={subsidy}
                    onChange={(e) => handleSubsidyChange(e.target.value)}
                    placeholder="0"
                    className="lords-input w-full h-11 px-3.5 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
            </section>

            <aside className="lg:col-span-5 lg:order-1 space-y-4 lg:sticky lg:top-24">
              <div
                className="rounded-2xl p-6 border space-y-5"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      {t('calculator.convert.resultUnits', 'Вийде військ')} ({convTier} ·{' '}
                      {troopTypes.find((x) => x.id === convType)?.label})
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
                    className="text-3xl font-semibold font-mono tabular-nums tracking-[-0.02em] flex items-center gap-2.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Swords className="w-6 h-6" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                    <span>{convCalc.units.toLocaleString()}</span>
                  </div>
                  {event120 && convCalc.days > 0 && (
                    <div className="text-xs font-mono tabular-nums mt-1" style={{ color: '#34d399' }}>
                      {convCalc.days} {uDays} → {convCalc.effectiveDays.toFixed(1)} {uDays}
                    </div>
                  )}
                </div>

                <div
                  className="grid grid-cols-2 gap-3 pt-4 border-t"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="rounded-xl p-3 border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      {t('calculator.train.mightGain', 'Приріст міці')}
                    </div>
                    <div className="font-mono text-base font-semibold tabular-nums" style={{ color: '#34d399' }}>
                      +{formatCompact(convCalc.might)}
                    </div>
                  </div>
                  <div
                    className="rounded-xl p-3 border"
                    style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                      {t('calculator.convert.gemsEquiv', 'Еквівалент у Gems')}
                    </div>
                    <div className="font-mono text-base font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                      {convCalc.gems.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {t('calculator.train.resources', 'Потрібні ресурси')}
                  </div>
                  {renderResourceRows(convCalc.rss, convCalc.mask, convCalc.tier.gold)}
                </div>
              </div>

              {renderShopBridge(convCalc.maxRss, true)}
            </aside>
          </div>
        )}

        {/* ========================================= */}
        {/* TAB 5: ПРОПОРЦІЯ АРМІЇ ТА КАЗАРМИ         */}
        {/* ========================================= */}
        {activeTab === 'planner' && (
          <ArmyPlannerTab
            trainSpeed={trainSpeed}
            setTrainSpeed={setTrainSpeed}
            formatTime={formatTime}
            bagDays={bagCalc.decDays}
            onOpenBag={() => setActiveTab('speedups')}
            incomingBagTrigger={plannerBagTrigger}
            event120={event120}
            setEvent120={setEvent120}
          />
        )}

        {/* Footer note */}
        <p className="text-xs text-center pt-2" style={{ color: 'var(--text-muted)' }}>
          {t(
            'calculator.footerNote',
            'Формули T1–T4 звірено з офіційним калькулятором Lords Mobile. Ваші налаштування швидкості й сумки зберігаються автоматично'
          )}
        </p>
      </div>
    </div>
  );
};

export default Calculator;
