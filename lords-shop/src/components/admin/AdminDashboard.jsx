import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign, TrendingUp, ShoppingBag, Users, Ticket, Clock,
  AlertCircle, Loader2, ArrowUpRight, ArrowDownRight,
  Flame, BarChart2, Zap, Star, Package, Download, Wallet,
  Coins, Globe, Send, Layers, Percent
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiGet } from '../../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../../config/api';
import MarginAuditWidget from './MarginAuditWidget';

const PERIODS = [
  { id: 'today', label: 'Сьогодні' },
  { id: '7d', label: '7 днів' },
  { id: '30d', label: '30 днів' },
  { id: 'month', label: 'Цей місяць' },
  { id: 'all', label: 'Весь час' },
];

const MiniBarChart = ({ data, colorRevenue = '#3b82f6', colorProfit = '#10b981' }) => {
  const maxVal = Math.max(...data.map((d) => Math.max(d.revenue || 0, d.profit || 0)), 1);
  const dense = data.length > 14;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ background: colorRevenue }} />
            <span className="text-[11px] font-bold text-slate-400">Продажі (без поповнень)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ background: colorProfit }} />
            <span className="text-[11px] font-bold text-slate-400">Чистий прибуток</span>
          </div>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">Наведіть на стовпчик для деталей</span>
      </div>

      <div className="flex items-end gap-1 h-32 pt-2">
        {data.map((d, i) => {
          const revHeight = maxVal > 0 ? (Math.max(0, d.revenue) / maxVal) * 100 : 0;
          const profHeight = maxVal > 0 ? (Math.max(0, d.profit) / maxVal) * 100 : 0;
          const isLast = i === data.length - 1;
          return (
            <div key={i} className="flex-1 flex items-end gap-[2px] h-full group relative">
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-[11px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-all duration-150 pointer-events-none z-20 shadow-2xl">
                <div className="font-black text-white mb-1">{d.date} ({d.day})</div>
                <div style={{ color: colorRevenue }}>Продажі: <span className="font-bold">${Number(d.revenue || 0).toFixed(2)}</span></div>
                <div style={{ color: colorProfit }}>Чистий прибуток: <span className="font-bold">${Number(d.profit || 0).toFixed(2)}</span></div>
                {Number(d.topups || 0) > 0 && (
                  <div className="text-amber-400">Поповнення: <span className="font-bold">${Number(d.topups).toFixed(2)}</span></div>
                )}
                <div className="text-slate-400 mt-0.5">Замовлень: <span className="font-bold text-white">{d.orders}</span></div>
              </div>
              <div
                className="flex-1 rounded-t-sm transition-all duration-300"
                style={{
                  height: `${Math.max(revHeight, d.revenue > 0 ? 5 : 2)}%`,
                  background: isLast ? colorRevenue : `${colorRevenue}90`,
                  boxShadow: isLast ? `0 0 8px ${colorRevenue}60` : 'none',
                }}
              />
              <div
                className="flex-1 rounded-t-sm transition-all duration-300"
                style={{
                  height: `${Math.max(profHeight, d.profit > 0 ? 5 : 2)}%`,
                  background: isLast ? colorProfit : `${colorProfit}90`,
                  boxShadow: isLast ? `0 0 8px ${colorProfit}60` : 'none',
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex mt-1.5">
        {data.map((d, i) => {
          const showLabel = !dense || i === 0 || i === data.length - 1 || i % 5 === 0;
          return (
            <div key={i} className="flex-1 text-center overflow-hidden">
              {showLabel && (
                <span
                  className="text-[10px] font-bold"
                  style={{ color: i === data.length - 1 ? '#f1f5f9' : '#475569' }}
                >
                  {d.date}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, subValue, subLabel, color, glowColor, trend, onClick }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`rounded-2xl p-5 relative overflow-hidden border transition-all duration-300 ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        background: '#0d1117',
        borderColor: hovered ? `${glowColor}60` : '#1e293b',
        boxShadow: hovered ? `0 0 24px ${glowColor}28` : '0 2px 8px rgba(0,0,0,0.3)',
        transform: hovered && onClick ? 'translateY(-2px)' : 'none',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <div
        className="absolute -right-6 -top-6 w-28 h-28 rounded-full blur-3xl transition-all duration-300 pointer-events-none"
        style={{ background: `${glowColor}${hovered ? '25' : '12'}` }}
      />

      <div className="relative z-10">
        <div className="flex items-start justify-between mb-3.5">
          <div
            className="p-2.5 rounded-xl border"
            style={{ background: `${glowColor}20`, borderColor: `${glowColor}30`, color }}
          >
            {icon}
          </div>
          {trend !== undefined && trend !== null && (
            <div
              className="flex items-center gap-0.5 text-[11px] font-black px-2 py-1 rounded-full border"
              style={
                trend >= 0
                  ? { background: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.3)', color: '#10b981' }
                  : { background: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' }
              }
              title="Порівняно з попереднім аналогічним періодом"
            >
              {trend >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {Math.abs(trend)}%
            </div>
          )}
        </div>

        <div className="text-xs font-bold text-slate-400 mb-1">{label}</div>
        <div className="text-2xl font-black text-slate-100 font-mono">{value}</div>

        {(subValue !== undefined || subLabel) && (
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            {subValue !== undefined && (
              <span className="text-xs font-black" style={{ color }}>{subValue}</span>
            )}
            {subLabel && (
              <span className="text-[11px] font-medium text-slate-500">{subLabel}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const AdminDashboard = ({ adminOrders, adminUsers, adminPromoList, setActiveTab }) => {
  const [period, setPeriod] = useState('7d');
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = useCallback(async (selectedPeriod, silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      const data = await apiGet(`${getFullUrl(API_ENDPOINTS.ADMIN_DASHBOARD_STATS)}?period=${selectedPeriod}`);
      setStats(data);
    } catch (err) {
      if (!silent) toast.error('Не вдалося завантажити P&L статистику');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats(period, false);
    const interval = setInterval(() => fetchStats(period, true), 30000);
    return () => clearInterval(interval);
  }, [period, fetchStats]);

  const pnl = stats?.pnl || {
    gross_sales: 0,
    topup_inflow: 0,
    gross_profit: 0,
    cashback_cost: 0,
    referral_cost: 0,
    net_profit: 0,
    margin_pct: 0,
    avg_order_value: 0,
    sales_orders: 0,
    topup_orders: 0,
  };
  const allTimePnl = stats?.all_time_pnl || pnl;
  const deltas = stats?.deltas;
  const overview = stats?.overview;
  const chart = stats?.daily_chart || [];
  const byCategory = stats?.by_category || [];
  const byChannel = stats?.by_channel || { website: { revenue: 0, orders: 0 }, telegram: { revenue: 0, orders: 0 } };
  const topProducts = stats?.top_products || [];
  const recentOrders = stats?.recent_orders || [];
  const clientLiability = stats?.client_balance_liability ?? 0;

  const periodLabel = PERIODS.find((p) => p.id === period)?.label || period;

  // 📥 Експорт P&L звіту у CSV (UTF-8 BOM для ідеального відкриття в Excel)
  const handleExportPnLCsv = () => {
    if (!stats) return;
    const bom = '\uFEFF';
    const lines = [
      ['LordTreasury — Фінансовий звіт P&L', `Період: ${periodLabel}`, `Сформовано: ${new Date().toLocaleString('uk-UA')}`].join(';'),
      '',
      ['ПОКАЗНИК P&L', 'СУМА ($)', 'ПРИМІТКА'].join(';'),
      ['Продажі товарів (Gross Sales)', pnl.gross_sales.toFixed(2), `${pnl.sales_orders} виконаних замовлень (без topup)`].join(';'),
      ['Середній чек (AOV)', pnl.avg_order_value.toFixed(2), 'На 1 товарне замовлення'].join(';'),
      ['Валовий прибуток (Gross Profit)', pnl.gross_profit.toFixed(2), 'Продажі мінус собівартість'].join(';'),
      ['Витрати на кешбек', `-${pnl.cashback_cost.toFixed(2)}`, 'Нараховано покупцям монетами'].join(';'),
      ['Витрати на рефералку', `-${pnl.referral_cost.toFixed(2)}`, 'Нараховано реферерам'].join(';'),
      ['ЧЕСНИЙ ЧИСТИЙ ПРИБУТОК (Net Profit)', pnl.net_profit.toFixed(2), `Маржа: ${pnl.margin_pct}%`].join(';'),
      ['Поповнення балансу (Cash Inflow)', pnl.topup_inflow.toFixed(2), `${pnl.topup_orders} поповнень (окремо від продажів)`].join(';'),
      ['Зобов\'язання (Баланси клієнтів)', clientLiability.toFixed(2), 'Загальна сума монет на акаунтах юзерів'].join(';'),
      '',
      ['РОЗБИВКА ПО КАТЕГОРІЯХ', 'ПРОДАЖІ ($)', 'ЧИСТИЙ ПРИБУТОК ($)', 'ЗАМОВЛЕНЬ'].join(';'),
      ...byCategory.map((c) => [c.label, Number(c.revenue).toFixed(2), Number(c.net_profit).toFixed(2), c.orders].join(';')),
      '',
      ['ДАТА', 'ПРОДАЖІ ($)', 'ВАЛОВИЙ ПРИБУТОК ($)', 'КЕШБЕК ($)', 'РЕФЕРАЛИ ($)', 'ЧИСТИЙ ПРИБУТОК ($)', 'ПОПОВНЕННЯ ($)', 'ЗАМОВЛЕНЬ'].join(';'),
      ...chart.map((d) => [
        d.iso_date || d.date,
        Number(d.revenue || 0).toFixed(2),
        Number(d.gross_profit || 0).toFixed(2),
        Number(d.cashback || 0).toFixed(2),
        Number(d.referrals || 0).toFixed(2),
        Number(d.profit || 0).toFixed(2),
        Number(d.topups || 0).toFixed(2),
        d.orders || 0,
      ].join(';')),
    ];

    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lordtreasury_pnl_${period}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`P&L звіт (${periodLabel}) експортовано для Excel!`);
  };

  const statusConfig = {
    new:              { label: 'Нове',          bg: 'rgba(59,130,246,0.15)',  border: 'rgba(59,130,246,0.4)',  color: '#60a5fa' },
    awaiting_payment: { label: 'Очікує оплату', bg: 'rgba(139,92,246,0.15)',  border: 'rgba(139,92,246,0.4)',  color: '#a78bfa' },
    paid_processing:  { label: 'В роботі',      bg: 'rgba(245,158,11,0.15)',  border: 'rgba(245,158,11,0.4)',  color: '#fbbf24' },
    processing:       { label: 'В обробці',     bg: 'rgba(245,158,11,0.15)',  border: 'rgba(245,158,11,0.4)',  color: '#fbbf24' },
    delivered:        { label: 'Доставлено',    bg: 'rgba(249,115,22,0.15)',  border: 'rgba(249,115,22,0.4)',  color: '#fb923c' },
    completed:        { label: 'Виконано',      bg: 'rgba(16,185,129,0.15)',  border: 'rgba(16,185,129,0.4)',  color: '#34d399' },
    cancelled:        { label: 'Скасовано',     bg: 'rgba(239,68,68,0.15)',   border: 'rgba(239,68,68,0.4)',   color: '#f87171' },
  };

  const totalChannelRev = (byChannel.website?.revenue || 0) + (byChannel.telegram?.revenue || 0);
  const webShare = totalChannelRev > 0 ? Math.round(((byChannel.website?.revenue || 0) / totalChannelRev) * 100) : 0;
  const tgShare = totalChannelRev > 0 ? 100 - webShare : 0;

  if (isLoading && !stats) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="w-10 h-10 text-blue-400 animate-spin" />
        <p className="text-slate-400 font-medium text-sm">Рахуємо чесну P&L статистику...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">

      {/* ─── ШАПКА + ФІЛЬТРИ ПЕРІОДІВ + ЕКСПОРТ ─── */}
      <div className="rounded-2xl p-5 sm:p-6 border flex flex-col gap-4" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
              <BarChart2 className="w-6 h-6 text-blue-400" />
              Фінансовий P&L Дашборд
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            </h1>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Без подвійного обліку поповнень балансу • Із вирахуванням кешбеку та реферальних бонусів
            </p>
          </div>

          <button
            onClick={handleExportPnLCsv}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/35 font-bold text-xs rounded-xl transition-all shrink-0"
          >
            <Download className="w-4 h-4" />
            Експорт P&L (Excel / CSV)
          </button>
        </div>

        {/* Перемикач періодів */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-800/80">
          {PERIODS.map((p) => {
            const active = period === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all border ${
                  active
                    ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white border-red-500/50 shadow-[0_0_14px_rgba(225,29,72,0.35)]'
                    : 'bg-slate-900/90 text-slate-400 hover:text-white border-slate-800 hover:border-slate-700'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          {isLoading && <Loader2 className="w-4 h-4 text-slate-400 animate-spin ml-1" />}
        </div>
      </div>

      {/* ─── 4 ГОЛОВНІ P&L КАРТКИ ЗА ОБРАНИЙ ПЕРІОД ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <StatCard
          icon={<DollarSign className="w-5 h-5" />}
          label={`Продажі (${periodLabel})`}
          value={`$${pnl.gross_sales.toFixed(2)}`}
          subValue={`${pnl.sales_orders} зам.`}
          subLabel={`• Сер. чек $${pnl.avg_order_value.toFixed(2)}`}
          trend={deltas?.sales_pct}
          color="#60a5fa"
          glowColor="#3b82f6"
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5" />}
          label={`Чистий прибуток (${periodLabel})`}
          value={`$${pnl.net_profit.toFixed(2)}`}
          subValue={`Маржа ${pnl.margin_pct}%`}
          subLabel={`• Вал: $${pnl.gross_profit.toFixed(2)}`}
          trend={deltas?.net_profit_pct}
          color="#34d399"
          glowColor="#10b981"
        />
        <StatCard
          icon={<Wallet className="w-5 h-5" />}
          label={`Поповнення балансу (${periodLabel})`}
          value={`$${pnl.topup_inflow.toFixed(2)}`}
          subValue={`${pnl.topup_orders} оп.`}
          subLabel="• Окремо від продажів"
          trend={deltas?.topup_pct}
          color="#fbbf24"
          glowColor="#f59e0b"
        />
        <StatCard
          icon={<AlertCircle className="w-5 h-5" />}
          label="Активні тікети / Баланси"
          value={overview?.active_orders ?? 0}
          subValue={`$${clientLiability.toFixed(2)}`}
          subLabel="на балансах клієнтів"
          color="#a78bfa"
          glowColor="#7c3aed"
          onClick={() => setActiveTab('orders')}
        />
      </div>

      {/* ─── КОНТРОЛЬ ЗБИТКОВОСТІ (КЕШБЕК + РЕФЕРАЛКА) ─── */}
      <MarginAuditWidget setActiveTab={setActiveTab} />

      {/* ─── P&L РОЗШИФРОВКА + ГРАФІК ─── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Формула P&L + Весь час */}
        <div className="xl:col-span-1 rounded-2xl p-5 border space-y-4" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              <Percent className="w-4 h-4 text-emerald-400" />
              Структура P&L ({periodLabel})
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <span className="text-slate-400 font-bold">Продажі товарів (без topup)</span>
              <span className="font-mono font-black text-blue-400">${pnl.gross_sales.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <span className="text-slate-400 font-bold">Валовий прибуток (після собів.)</span>
              <span className="font-mono font-black text-slate-200">${pnl.gross_profit.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-950/20 border border-rose-500/20">
              <span className="text-rose-300 font-bold">− Витрати на кешбек</span>
              <span className="font-mono font-black text-rose-400">-${pnl.cashback_cost.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-950/20 border border-amber-500/20">
              <span className="text-amber-300 font-bold">− Реферальні бонуси</span>
              <span className="font-mono font-black text-amber-400">-${pnl.referral_cost.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/35">
              <span className="text-emerald-300 font-black uppercase">Чесний Net Profit</span>
              <span className="font-mono font-black text-base text-emerald-400">${pnl.net_profit.toFixed(2)}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-1.5 text-[11px]">
            <div className="text-slate-500 font-black uppercase tracking-wider mb-2">Підсумок за весь час</div>
            <div className="flex justify-between">
              <span className="text-slate-400">Товарні продажі:</span>
              <span className="font-mono font-bold text-white">${allTimePnl.gross_sales.toFixed(2)} ({allTimePnl.sales_orders} зам.)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Чистий прибуток:</span>
              <span className="font-mono font-bold text-emerald-400">${allTimePnl.net_profit.toFixed(2)} ({allTimePnl.margin_pct}%)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Поповнення балансу:</span>
              <span className="font-mono font-bold text-amber-400">${allTimePnl.topup_inflow.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Користувачів / Промо:</span>
              <span className="font-mono font-bold text-slate-300">{overview?.total_users ?? adminUsers.length} / {overview?.total_promo_uses ?? 0} акт.</span>
            </div>
          </div>
        </div>

        {/* Графік динаміки */}
        <div className="xl:col-span-2 rounded-2xl p-5 border flex flex-col justify-between" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-blue-400" />
                Динаміка продажів і прибутку ({chart.length} дн.)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Реальні виконані продажі без дублювання поповнень</p>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold text-slate-500">Пік дня</div>
              <div className="text-sm font-black text-blue-400 font-mono">
                ${Math.max(...chart.map((d) => d.revenue || 0), 0).toFixed(2)}
              </div>
            </div>
          </div>

          {chart.length > 0 ? (
            <MiniBarChart data={chart} />
          ) : (
            <div className="flex items-center justify-center h-36 text-slate-600 text-sm">Немає даних</div>
          )}

          {/* Канали продажів: Сайт vs Telegram */}
          <div className="mt-5 pt-4 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-slate-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-400" />
                Сайт / WebApp: <strong className="text-white">${(byChannel.website?.revenue || 0).toFixed(2)}</strong> ({byChannel.website?.orders || 0})
              </span>
              <span className="font-bold text-slate-400 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-sky-400" />
                Telegram Бот: <strong className="text-white">${(byChannel.telegram?.revenue || 0).toFixed(2)}</strong> ({byChannel.telegram?.orders || 0})
              </span>
            </div>
            <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-800">
              <div className="bg-blue-500 transition-all duration-500" style={{ width: `${webShare}%` }} />
              <div className="bg-sky-400 transition-all duration-500" style={{ width: `${tgShare}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* ─── КАТЕГОРІЇ + ТОП ТОВАРІВ + ОСТАННІ ЗАМОВЛЕННЯ ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">

        {/* Розбивка по категоріях */}
        <div className="lg:col-span-4 rounded-2xl p-5 border" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
          <h2 className="text-base font-black text-white flex items-center gap-2 mb-4">
            <Layers className="w-5 h-5 text-violet-400" />
            По категоріях ({periodLabel})
          </h2>
          <div className="space-y-3">
            {byCategory.map((cat) => {
              const maxCatRev = Math.max(...byCategory.map((c) => c.revenue || 0), 1);
              const pct = Math.round(((cat.revenue || 0) / maxCatRev) * 100);
              return (
                <div key={cat.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">{cat.label} <span className="text-slate-500">({cat.orders})</span></span>
                    <span className="font-mono font-black text-white">
                      ${Number(cat.revenue).toFixed(2)}
                      <span className="text-emerald-400 ml-1.5 text-[11px]">+${Number(cat.net_profit).toFixed(2)}</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Топ 5 товарів */}
        <div className="lg:col-span-3 rounded-2xl p-5 border" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
          <h2 className="text-base font-black text-white flex items-center gap-2 mb-4">
            <Flame className="w-5 h-5 text-orange-400" />
            Топ продажів
          </h2>

          {topProducts.length > 0 ? (
            <div className="space-y-3">
              {topProducts.map((p, i) => {
                const maxCount = topProducts[0]?.count || 1;
                const pct = (p.count / maxCount) * 100;
                const colors = ['#f59e0b', '#94a3b8', '#cd7f32', '#60a5fa', '#10b981'];
                return (
                  <div key={i} className="flex items-center gap-2.5">
                    <span className="text-sm font-black w-5">
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-slate-300 truncate pr-2">{p.name}</span>
                        <span className="text-xs font-black text-white whitespace-nowrap">{p.count}×</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colors[i] || '#475569' }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <Package className="w-8 h-8 text-slate-700" />
              <p className="text-slate-600 text-xs font-medium">Продажів за період немає</p>
            </div>
          )}
        </div>

        {/* Останні замовлення */}
        <div className="lg:col-span-5 rounded-2xl p-5 border" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-400" />
              Останні замовлення
            </h2>
            <button
              onClick={() => setActiveTab('orders')}
              className="text-xs font-black text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1"
            >
              Всі <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-2">
            {recentOrders.map((order) => {
              const sc = statusConfig[order.status] || statusConfig.new;
              return (
                <div
                  key={order.id}
                  className="flex items-center justify-between p-2.5 rounded-xl border transition-colors cursor-pointer bg-[#060c14] border-slate-800 hover:border-slate-700"
                  onClick={() => setActiveTab('orders')}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="font-mono text-xs px-2 py-1 rounded-lg border font-black bg-slate-900 border-slate-800 text-slate-400">
                      #{order.id}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span>${order.total}</span>
                        {order.is_topup ? (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            Поповнення
                          </span>
                        ) : (
                          <span className="text-emerald-400 text-xs font-black">+${order.profit}</span>
                        )}
                        <span className="text-[10px] font-bold text-slate-500">
                          {order.channel === 'telegram' ? 'TG' : 'Web'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">{order.created_at}</div>
                    </div>
                  </div>
                  <div
                    className="text-[10px] font-black uppercase px-2 py-1 rounded-lg border whitespace-nowrap ml-2"
                    style={{ background: sc.bg, borderColor: sc.border, color: sc.color }}
                  >
                    {sc.label}
                  </div>
                </div>
              );
            })}
            {recentOrders.length === 0 && (
              <div className="text-center py-8 text-slate-600 text-sm font-medium">Замовлень поки немає</div>
            )}
          </div>
        </div>
      </div>

      {/* ─── ШВИДКІ ДІЇ ─── */}
      <div className="rounded-2xl p-5 border" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
        <h2 className="text-sm font-black text-slate-400 uppercase tracking-wider mb-3.5 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          Швидкі дії
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Замовлення', icon: <ShoppingBag className="w-5 h-5" />, tab: 'orders', color: '#3b82f6', badge: overview?.active_orders },
            { label: 'Каталог', icon: <Star className="w-5 h-5" />, tab: 'catalog', color: '#8b5cf6', badge: null },
            { label: 'Промо & Кешбек', icon: <Ticket className="w-5 h-5" />, tab: 'marketing', color: '#f59e0b', badge: null },
            { label: 'Юзери', icon: <Users className="w-5 h-5" />, tab: 'users', color: '#ef4444', badge: null },
          ].map((action, i) => (
            <button
              key={i}
              onClick={() => setActiveTab(action.tab)}
              className="flex items-center justify-between p-3.5 rounded-xl border transition-all text-left bg-[#060c14] border-slate-800 hover:border-slate-600 text-slate-300 hover:text-white"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg border" style={{ background: `${action.color}20`, borderColor: `${action.color}30`, color: action.color }}>
                  {action.icon}
                </div>
                <span className="font-bold text-sm">{action.label}</span>
              </div>
              {action.badge > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full min-w-[20px] text-center">
                  {action.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

    </div>
  );
};

export default AdminDashboard;
