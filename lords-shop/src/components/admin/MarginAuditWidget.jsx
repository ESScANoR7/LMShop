import React, { useState, useEffect } from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2, ArrowRight, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { apiGet } from '../../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../../config/api';

/**
 * Віджет контролю збитковості товарів при кешбеку (всі 5 рангів) та рефералці.
 * Показує, на яких товарах і з якого рангу магазин йде в мінус, і підказує безпечну ціну.
 */
const MarginAuditWidget = ({ setActiveTab }) => {
  const [audit, setAudit] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAudit = async () => {
      try {
        const data = await apiGet(getFullUrl(API_ENDPOINTS.ADMIN_MARGIN_AUDIT));
        if (active) setAudit(data);
      } catch (e) {
        // Не блокуємо решту дашборду при тимчасовій помилці
      } finally {
        if (active) setIsLoading(false);
      }
    };
    loadAudit();
    return () => { active = false; };
  }, []);

  if (isLoading) {
    return (
      <div className="rounded-2xl p-4 border flex items-center gap-3 text-xs text-slate-400" style={{ background: '#0d1117', borderColor: '#1e293b' }}>
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        Перевіряємо ціни товарів на збитковість при кешбеку та рефералці...
      </div>
    );
  }

  if (!audit) return null;

  const { summary, items = [], rates } = audit;
  const riskyItems = items.filter((i) => i.status === 'critical' || i.status === 'warning');
  const visibleItems = showAll ? items : riskyItems;
  const hasProblems = summary.critical_count > 0 || summary.warning_count > 0;

  return (
    <div
      className="rounded-2xl p-5 border space-y-4"
      style={{
        background: '#0d1117',
        borderColor: summary.critical_count > 0
          ? 'rgba(244, 63, 94, 0.45)'
          : summary.warning_count > 0
            ? 'rgba(245, 158, 11, 0.4)'
            : 'rgba(16, 185, 129, 0.35)',
      }}
    >
      {/* Заголовок-статус */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl border flex-shrink-0 ${
              summary.critical_count > 0
                ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                : summary.warning_count > 0
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                  : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
            }`}
          >
            {summary.critical_count > 0 ? (
              <ShieldAlert className="w-5 h-5" />
            ) : summary.warning_count > 0 ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2 flex-wrap">
              Контроль збитковості (Кешбек + Рефералка)
              {summary.critical_count > 0 && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/40">
                  🔴 Мінус: {summary.critical_count}
                </span>
              )}
              {summary.warning_count > 0 && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  ⚠️ Ризик (+реф): {summary.warning_count}
                </span>
              )}
              {!hasProblems && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                  ✅ Усі {summary.total_checked} позицій у плюсі
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Макс. кешбек (Emperor): RSS {rates?.max_cashback_by_cat?.rss ?? 0}% · Gems {rates?.max_cashback_by_cat?.gems ?? 0}% · Послуги {rates?.max_cashback_by_cat?.other ?? 0}% · Аки {rates?.max_cashback_by_cat?.account ?? 0}%
              {' '}| Рефералка: RSS {rates?.referral_by_cat?.rss ?? 0}% · Gems {rates?.referral_by_cat?.gems ?? 0}% · Послуги {rates?.referral_by_cat?.other ?? 0}% · Аки {rates?.referral_by_cat?.account ?? 0}%
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700 transition-colors self-start sm:self-center shrink-0"
        >
          {showAll ? (
            <>
              <ChevronUp className="w-4 h-4" /> Лише ризикові ({riskyItems.length})
            </>
          ) : (
            <>
              <ChevronDown className="w-4 h-4" /> Всі товари ({items.length})
            </>
          )}
        </button>
      </div>

      {/* Таблиця товарів */}
      {visibleItems.length > 0 && (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3">Товар</th>
                <th className="py-2 px-2 text-right">Собів.</th>
                <th className="py-2 px-2 text-right">Ціна</th>
                <th className="py-2 px-2">З якого рангу мінус</th>
                <th className="py-2 px-2 text-right">На макс. ранзі</th>
                <th className="py-2 px-2 text-right">Мін. ціна (без мінусу)</th>
                <th className="py-2 pl-2 text-right">Дія</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visibleItems.map((it, idx) => {
                const isCrit = it.status === 'critical';
                const isWarn = it.status === 'warning';
                return (
                  <tr key={`${it.category}_${it.id}_${it.is_bulk ? 'b' : 'r'}_${idx}`} className="hover:bg-slate-900/60 transition-colors">
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                        <span>{it.name}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                          {it.category_label}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-400">${it.cost.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-black text-white">${it.price.toFixed(2)}</td>
                    <td className="py-2.5 px-2">
                      {it.first_loss_tier_cb ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 font-bold text-[11px]">
                          🔴 Від {it.first_loss_tier_cb}
                        </span>
                      ) : it.first_loss_tier_full ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold text-[11px]">
                          ⚠️ Від {it.first_loss_tier_full}
                        </span>
                      ) : isWarn ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-300 font-bold text-[11px]">
                          ⚠️ Тонка маржа (&lt;3%)
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-bold text-[11px]">✅ Завжди в +</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      <div className={it.worst_profit_cb < 0 ? 'text-rose-400 font-black' : 'text-slate-300 font-bold'}>
                        КБ: {it.worst_profit_cb >= 0 ? '+' : ''}${it.worst_profit_cb.toFixed(2)}
                      </div>
                      <div className={`text-[10px] ${it.worst_profit_full < 0 ? 'text-rose-400 font-black' : 'text-emerald-400 font-bold'}`}>
                        +Реф: {it.worst_profit_full >= 0 ? '+' : ''}${it.worst_profit_full.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono">
                      <div className="text-amber-300 font-bold">КБ ≥ ${it.min_price_cb.toFixed(2)}</div>
                      <div className={`text-[10px] ${isCrit || isWarn ? 'text-emerald-400 font-black' : 'text-slate-500'}`}>
                        +Реф ≥ ${it.min_price_full.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveTab && setActiveTab(it.edit_tab)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-300 hover:text-white font-bold text-[11px] transition-colors"
                      >
                        Змінити <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default MarginAuditWidget;
