import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Users,
  Ticket,
  Clock,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  Flame,
  BarChart2,
  Zap,
  Star,
  Package,
  Download,
  Wallet,
  Globe,
  Send,
  Layers,
  Percent,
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
            <div className="w-2.5 h-2.5 rounded-sm" style={{ background: colorRevenue }} />
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Продажі (без поповнень)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-sm" style={{ background: colorProfit }} />
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Чистий прибуток
            </span>
          </div>
        </div>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Наведіть на стовпчик для деталей
        </span>
      </div>

      <div className="flex items-end gap-1 h-32 pt-2">
        {data.map((d, i) => {
          const revHeight = maxVal > 0 ? (Math.max(0, d.revenue) / maxVal) * 100 : 0;
          const profHeight = maxVal > 0 ? (Math.max(0, d.profit) / maxVal) * 100 : 0;
          const isLast = i === data.length - 1;
          return (
            <div key={i} className="flex-1 flex items-end gap-[2px] h-full group relative">
              <div
                className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 rounded-xl p-2.5 text-[11px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none z-20 border"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-default)',
                  boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
                }}
              >
                <div className="font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  {d.date} ({d.day})
                </div>
                <div style={{ color: colorRevenue }}>
                  Продажі: <span className="font-mono font-semibold">${Number(d.revenue || 0).toFixed(2)}</span>
                </div>
                <div style={{ color: colorProfit }}>
                  Чистий прибуток: <span className="font-mono font-semibold">${Number(d.profit || 0).toFixed(2)}</span>
                </div>
                {Number(d.topups || 0) > 0 && (
                  <div style={{ color: 'var(--gold)' }}>
                    Поповнення: <span className="font-mono font-semibold">${Number(d.topups).toFixed(2)}</span>
                  </div>
                )}
                <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Замовлень: <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>{d.orders}</span>
                </div>
              </div>
              <div
                className="flex-1 rounded-t-sm transition-all duration-200"
                style={{
                  height: `${Math.max(revHeight, d.revenue > 0 ? 5 : 2)}%`,
                  background: isLast ? colorRevenue : `${colorRevenue}85`,
                }}
              />
              <div
                className="flex-1 rounded-t-sm transition-all duration-200"
                style={{
                  height: `${Math.max(profHeight, d.profit > 0 ? 5 : 2)}%`,
                  background: isLast ? colorProfit : `${colorProfit}85`,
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
                  className="font-mono text-[10px]"
                  style={{ color: i === data.length - 1 ? 'var(--text-primary)' : 'var(--text-muted)' }}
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
      className={`rounded-2xl p-5 border transition-colors duration-150 ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        background: 'var(--bg-card)',
        borderColor: hovered ? 'var(--border-strong)' : 'var(--border-default)',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <div className="flex items-start justify-between mb-3.5">
        <div
          className="w-9 h-9 rounded-[10px] border flex items-center justify-center"
          style={{ background: `${glowColor}18`, borderColor: `${glowColor}30`, color }}
        >
          {icon}
        </div>
        {trend !== undefined && trend !== null && (
          <div
            className="flex items-center gap-0.5 font-mono text-[11px] font-medium px-2 py-0.5 rounded-md border"
            style={
              trend >= 0
                ? { background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.28)', color: '#34d399' }
                : { background: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.28)', color: '#f87171' }
            }
            title="Порівняно з попереднім аналогічним періодом"
          >
            {trend >= 0 ? <ArrowUpRight className="w-3 h-3" strokeWidth={2} /> : <ArrowDownRight className="w-3 h-3" strokeWidth={2} />}
            <span>{Math.abs(trend)}%</span>
          </div>
        )}
      </div>

      <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </div>
      <div className="text-2xl font-mono font-semibold tabular-nums tracking-tight" style={{ color: 'var(--text-primary)' }}>
        {value}
      </div>

      {(subValue !== undefined || subLabel) && (
        <div className="mt-2 flex items-center gap-1.5 flex-wrap text-xs">
          {subValue !== undefined && (
            <span className="font-mono font-semibold" style={{ color }}>
              {subValue}
            </span>
          )}
          {subLabel && <span style={{ color: 'var(--text-muted)' }}>{subLabel}</span>}
        </div>
      )}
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
  const byChannel = stats?.by_channel || {
    website: { revenue: 0, orders: 0 },
    telegram: { revenue: 0, orders: 0 },
  };
  const topProducts = stats?.top_products || [];
  const recentOrders = stats?.recent_orders || [];
  const clientLiability = stats?.client_balance_liability ?? 0;

  const periodLabel = PERIODS.find((p) => p.id === period)?.label || period;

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
      ["Зобов'язання (Баланси клієнтів)", clientLiability.toFixed(2), 'Загальна сума монет на акаунтах юзерів'].join(';'),
      '',
      ['РОЗБИВКА ПО КАТЕГОРІЯХ', 'ПРОДАЖІ ($)', 'ЧИСТИЙ ПРИБУТОК ($)', 'ЗАМОВЛЕНЬ'].join(';'),
      ...byCategory.map((c) => [c.label, Number(c.revenue).toFixed(2), Number(c.net_profit).toFixed(2), c.orders].join(';')),
      '',
      ['ДАТА', 'ПРОДАЖІ ($)', 'ВАЛОВИЙ ПРИБУТОК ($)', 'КЕШБЕК ($)', 'РЕФЕРАЛИ ($)', 'ЧИСТИЙ ПРИБУТОК ($)', 'ПОПОВНЕННЯ ($)', 'ЗАМОВЛЕНЬ'].join(';'),
      ...chart.map((d) =>
        [
          d.iso_date || d.date,
          Number(d.revenue || 0).toFixed(2),
          Number(d.gross_profit || 0).toFixed(2),
          Number(d.cashback || 0).toFixed(2),
          Number(d.referrals || 0).toFixed(2),
          Number(d.profit || 0).toFixed(2),
          Number(d.topups || 0).toFixed(2),
          d.orders || 0,
        ].join(';')
      ),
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
    new: { label: 'Нове', bg: 'rgba(59,130,246,0.12)', border: 'rgba(59,130,246,0.3)', color: '#60a5fa' },
    awaiting_payment: { label: 'Очікує оплату', bg: 'rgba(139,92,246,0.12)', border: 'rgba(139,92,246,0.3)', color: '#a78bfa' },
    paid_processing: { label: 'В роботі', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', color: '#fbbf24' },
    processing: { label: 'В обробці', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', color: '#fbbf24' },
    delivered: { label: 'Доставлено', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.3)', color: '#fb923c' },
    completed: { label: 'Виконано', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.3)', color: '#34d399' },
    cancelled: { label: 'Скасовано', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.3)', color: '#f87171' },
  };

  const totalChannelRev = (byChannel.website?.revenue || 0) + (byChannel.telegram?.revenue || 0);
  const webShare = totalChannelRev > 0 ? Math.round(((byChannel.website?.revenue || 0) / totalChannelRev) * 100) : 0;
  const tgShare = totalChannelRev > 0 ? 100 - webShare : 0;

  if (isLoading && !stats) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--text-accent)' }} />
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Рахуємо чесну P&L статистику...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Period Filters + Export */}
      <div
        className="rounded-2xl p-5 sm:p-6 border flex flex-col gap-4"
        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold flex items-center gap-2.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
              <BarChart2 className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
              <span>Фінансовий P&L Дашборд</span>
              <span
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium px-2 py-0.5 rounded-md border"
                style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  borderColor: 'rgba(16, 185, 129, 0.28)',
                  color: '#34d399',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Live
              </span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Без подвійного обліку поповнень балансу • Із вирахуванням кешбеку та реферальних бонусів
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportPnLCsv}
            className="h-9 px-3.5 rounded-[10px] inline-flex items-center justify-center gap-2 text-xs font-semibold border transition-colors shrink-0 cursor-pointer"
            style={{
              background: 'rgba(16, 185, 129, 0.12)',
              borderColor: 'rgba(16, 185, 129, 0.3)',
              color: '#34d399',
            }}
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Експорт P&L (CSV)</span>
          </button>
        </div>

        {/* Period Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {PERIODS.map((p) => {
            const active = period === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className="h-8 px-3 rounded-lg text-xs font-medium transition-colors border cursor-pointer"
                style={
                  active
                    ? { background: 'var(--accent)', borderColor: 'var(--border-accent)', color: '#ffffff' }
                    : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                }
              >
                {p.label}
              </button>
            );
          })}
          {isLoading && <Loader2 className="w-4 h-4 animate-spin ml-1" style={{ color: 'var(--text-muted)' }} />}
        </div>
      </div>

      {/* 4 Main P&L KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={<DollarSign className="w-4 h-4" strokeWidth={1.75} />}
          label={`Продажі (${periodLabel})`}
          value={`$${pnl.gross_sales.toFixed(2)}`}
          subValue={`${pnl.sales_orders} зам.`}
          subLabel={`• Сер. чек $${pnl.avg_order_value.toFixed(2)}`}
          trend={deltas?.sales_pct}
          color="#60a5fa"
          glowColor="#3b82f6"
        />
        <StatCard
          icon={<TrendingUp className="w-4 h-4" strokeWidth={1.75} />}
          label={`Чистий прибуток (${periodLabel})`}
          value={`$${pnl.net_profit.toFixed(2)}`}
          subValue={`Маржа ${pnl.margin_pct}%`}
          subLabel={`• Вал: $${pnl.gross_profit.toFixed(2)}`}
          trend={deltas?.net_profit_pct}
          color="#34d399"
          glowColor="#10b981"
        />
        <StatCard
          icon={<Wallet className="w-4 h-4" strokeWidth={1.75} />}
          label={`Поповнення балансу (${periodLabel})`}
          value={`$${pnl.topup_inflow.toFixed(2)}`}
          subValue={`${pnl.topup_orders} оп.`}
          subLabel="• Окремо від продажів"
          trend={deltas?.topup_pct}
          color="#fbbf24"
          glowColor="#f59e0b"
        />
        <StatCard
          icon={<AlertCircle className="w-4 h-4" strokeWidth={1.75} />}
          label="Активні тікети / Баланси"
          value={overview?.active_orders ?? 0}
          subValue={`$${clientLiability.toFixed(2)}`}
          subLabel="на балансах клієнтів"
          color="#a78bfa"
          glowColor="#7c3aed"
          onClick={() => setActiveTab('orders')}
        />
      </div>

      {/* Margin Audit Widget */}
      <MarginAuditWidget setActiveTab={setActiveTab} />

      {/* P&L Breakdown + Daily Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* P&L Formula */}
        <div
          className="xl:col-span-1 rounded-2xl p-5 border space-y-4"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <Percent className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
            <span>Структура P&L ({periodLabel})</span>
          </h2>

          <div className="space-y-2 text-xs">
            <div
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Продажі товарів (без topup)</span>
              <span className="font-mono font-semibold text-blue-400">${pnl.gross_sales.toFixed(2)}</span>
            </div>
            <div
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Валовий прибуток (після собів.)</span>
              <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
                ${pnl.gross_profit.toFixed(2)}
              </span>
            </div>
            <div
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border"
              style={{ background: 'rgba(239, 68, 68, 0.08)', borderColor: 'rgba(239, 68, 68, 0.22)' }}
            >
              <span className="text-rose-300">− Витрати на кешбек</span>
              <span className="font-mono font-semibold text-rose-400">-${pnl.cashback_cost.toFixed(2)}</span>
            </div>
            <div
              className="flex items-center justify-between px-3 py-2.5 rounded-xl border"
              style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.24)' }}
            >
              <span style={{ color: 'var(--gold)' }}>− Реферальні бонуси</span>
              <span className="font-mono font-semibold" style={{ color: 'var(--gold)' }}>
                -${pnl.referral_cost.toFixed(2)}
              </span>
            </div>
            <div
              className="flex items-center justify-between px-3 py-3 rounded-xl border"
              style={{ background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.32)' }}
            >
              <span className="font-semibold text-emerald-300">Чесний Net Profit</span>
              <span className="font-mono font-semibold text-base text-emerald-400">${pnl.net_profit.toFixed(2)}</span>
            </div>
          </div>

          <div className="pt-3 border-t space-y-1.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
              Підсумок за весь час
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>Товарні продажі:</span>
              <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                ${allTimePnl.gross_sales.toFixed(2)} ({allTimePnl.sales_orders} зам.)
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>Чистий прибуток:</span>
              <span className="font-mono font-medium text-emerald-400">
                ${allTimePnl.net_profit.toFixed(2)} ({allTimePnl.margin_pct}%)
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>Поповнення балансу:</span>
              <span className="font-mono font-medium" style={{ color: 'var(--gold)' }}>
                ${allTimePnl.topup_inflow.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: 'var(--text-secondary)' }}>Користувачів / Промо:</span>
              <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                {overview?.total_users ?? adminUsers.length} / {overview?.total_promo_uses ?? 0} акт.
              </span>
            </div>
          </div>
        </div>

        {/* Daily Dynamics Chart */}
        <div
          className="xl:col-span-2 rounded-2xl p-5 border flex flex-col justify-between"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <div className="flex items-center justify-between mb-4 gap-3">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <BarChart2 className="w-4 h-4 text-blue-400" strokeWidth={1.75} />
                <span>Динаміка продажів і прибутку ({chart.length} дн.)</span>
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Реальні виконані продажі без дублювання поповнень
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Пік дня
              </div>
              <div className="text-sm font-mono font-semibold text-blue-400">
                ${Math.max(...chart.map((d) => d.revenue || 0), 0).toFixed(2)}
              </div>
            </div>
          </div>

          {chart.length > 0 ? (
            <MiniBarChart data={chart} />
          ) : (
            <div className="flex items-center justify-center h-36 text-sm" style={{ color: 'var(--text-muted)' }}>
              Немає даних
            </div>
          )}

          {/* Sales Channels */}
          <div className="mt-5 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-xs mb-2 flex-wrap gap-2">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <Globe className="w-3.5 h-3.5 text-blue-400" strokeWidth={1.75} />
                <span>
                  Сайт / WebApp:{' '}
                  <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                    ${(byChannel.website?.revenue || 0).toFixed(2)}
                  </strong>{' '}
                  ({byChannel.website?.orders || 0})
                </span>
              </span>
              <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                <Send className="w-3.5 h-3.5 text-sky-400" strokeWidth={1.75} />
                <span>
                  Telegram Бот:{' '}
                  <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                    ${(byChannel.telegram?.revenue || 0).toFixed(2)}
                  </strong>{' '}
                  ({byChannel.telegram?.orders || 0})
                </span>
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden flex" style={{ background: 'var(--bg-base)' }}>
              <div className="bg-blue-500 transition-all duration-300" style={{ width: `${webShare}%` }} />
              <div className="bg-sky-400 transition-all duration-300" style={{ width: `${tgShare}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Categories + Top Products + Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Categories */}
        <div
          className="lg:col-span-4 rounded-2xl p-5 border"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-4" style={{ color: 'var(--text-primary)' }}>
            <Layers className="w-4 h-4 text-violet-400" strokeWidth={1.75} />
            <span>По категоріях ({periodLabel})</span>
          </h2>
          <div className="space-y-3">
            {byCategory.map((cat) => {
              const maxCatRev = Math.max(...byCategory.map((c) => c.revenue || 0), 1);
              const pct = Math.round(((cat.revenue || 0) / maxCatRev) * 100);
              return (
                <div key={cat.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {cat.label} <span style={{ color: 'var(--text-muted)' }}>({cat.orders})</span>
                    </span>
                    <span className="font-mono font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      ${Number(cat.revenue).toFixed(2)}
                      <span className="text-emerald-400 ml-1.5 text-[11px]">+${Number(cat.net_profit).toFixed(2)}</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-base)' }}>
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 5 Products */}
        <div
          className="lg:col-span-3 rounded-2xl p-5 border"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-4" style={{ color: 'var(--text-primary)' }}>
            <Flame className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
            <span>Топ продажів</span>
          </h2>

          {topProducts.length > 0 ? (
            <div className="space-y-3">
              {topProducts.map((p, i) => {
                const maxCount = topProducts[0]?.count || 1;
                const pct = (p.count / maxCount) * 100;
                const colors = ['#f59e0b', '#94a3b8', '#cd7f32', '#60a5fa', '#10b981'];
                return (
                  <div key={i} className="flex items-center gap-2.5">
                    <span
                      className="font-mono text-[11px] font-semibold w-6 h-6 rounded-md border flex items-center justify-center flex-shrink-0"
                      style={{
                        background: 'var(--bg-base)',
                        borderColor: 'var(--border-default)',
                        color: i === 0 ? 'var(--gold)' : 'var(--text-secondary)',
                      }}
                    >
                      0{i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </span>
                        <span className="font-mono text-xs font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                          {p.count}×
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-base)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colors[i] || '#64748b' }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <Package className="w-7 h-7" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Продажів за період немає
              </p>
            </div>
          )}
        </div>

        {/* Recent Orders */}
        <div
          className="lg:col-span-5 rounded-2xl p-5 border"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Clock className="w-4 h-4 text-indigo-400" strokeWidth={1.75} />
              <span>Останні замовлення</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="text-xs font-medium transition-opacity hover:opacity-80 flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--text-accent)' }}
            >
              <span>Всі</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="space-y-2">
            {recentOrders.map((order) => {
              const sc = statusConfig[order.status] || statusConfig.new;
              return (
                <div
                  key={order.id}
                  className="flex items-center justify-between p-2.5 rounded-xl border transition-colors cursor-pointer"
                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                  onClick={() => setActiveTab('orders')}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="font-mono text-xs px-2 py-1 rounded-lg border font-medium"
                      style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                    >
                      #{order.id}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-mono font-semibold flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                        <span>${order.total}</span>
                        {order.is_topup ? (
                          <span
                            className="font-sans text-[11px] font-medium px-1.5 py-0.5 rounded border"
                            style={{ background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.28)', color: 'var(--gold)' }}
                          >
                            Поповнення
                          </span>
                        ) : (
                          <span className="text-emerald-400 text-xs font-medium">+${order.profit}</span>
                        )}
                        <span className="font-sans text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          {order.channel === 'telegram' ? 'TG' : 'Web'}
                        </span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {order.created_at}
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md border whitespace-nowrap ml-2"
                    style={{ background: sc.bg, borderColor: sc.border, color: sc.color }}
                  >
                    {sc.label}
                  </span>
                </div>
              );
            })}
            {recentOrders.length === 0 && (
              <div className="text-center py-8 text-sm" style={{ color: 'var(--text-muted)' }}>
                Замовлень поки немає
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div
        className="rounded-2xl p-5 border"
        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
      >
        <h2 className="text-sm font-semibold mb-3.5 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
          <Zap className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
          <span>Швидкі дії</span>
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Замовлення', icon: <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />, tab: 'orders', color: '#3b82f6', badge: overview?.active_orders },
            { label: 'Каталог', icon: <Star className="w-4 h-4" strokeWidth={1.75} />, tab: 'catalog', color: '#8b5cf6', badge: null },
            { label: 'Промо & Кешбек', icon: <Ticket className="w-4 h-4" strokeWidth={1.75} />, tab: 'marketing', color: '#f59e0b', badge: null },
            { label: 'Юзери', icon: <Users className="w-4 h-4" strokeWidth={1.75} />, tab: 'users', color: '#ef4444', badge: null },
          ].map((action, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActiveTab(action.tab)}
              className="flex items-center justify-between p-3.5 rounded-xl border transition-colors text-left cursor-pointer"
              style={{
                background: 'var(--bg-base)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0"
                  style={{ background: `${action.color}18`, borderColor: `${action.color}30`, color: action.color }}
                >
                  {action.icon}
                </div>
                <span className="font-medium text-sm truncate">{action.label}</span>
              </div>
              {action.badge > 0 && (
                <span className="bg-rose-500 text-white font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full min-w-[22px] text-center">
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
