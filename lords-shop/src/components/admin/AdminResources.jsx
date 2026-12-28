import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { PackageOpen, Plus, Trash2, Gem, Save, AlertTriangle, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiGet, apiPost, handleApiError } from '../../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../../config/api';
import { evaluateLiveMargin } from '../../utils/marginHelper';

const AdminResources = ({ 
  adminRssPacks, setAdminRssPacks, 
  adminGemsRates, setAdminGemsRates, 
  fetchResourcesAndGems 
}) => {
  const { t } = useTranslation();
  const [loyaltyRates, setLoyaltyRates] = useState(null);

  useEffect(() => {
    apiGet(getFullUrl(API_ENDPOINTS.ADMIN_MARGIN_AUDIT))
      .then((data) => { if (data?.rates) setLoyaltyRates(data.rates); })
      .catch(() => {});
  }, []);

  const handleSaveResourcesAndGems = async () => {
    const toastId = toast.loading(t('common.loading'));
    try {
      await Promise.all([
        apiPost(getFullUrl(API_ENDPOINTS.RESOURCES_BULK), adminRssPacks),
        apiPost(getFullUrl(API_ENDPOINTS.GEMS_BULK), adminGemsRates)
      ]);
      toast.success(t('common.success'), { id: toastId });
      fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, t('common.error'));
      toast.dismiss(toastId);
    }
  };

  const updateRss = (id, field, value) => setAdminRssPacks(prev => prev.map(pack => pack.id === id ? { ...pack, [field]: value } : pack));
  const removeRss = (id) => setAdminRssPacks(prev => prev.filter(pack => pack.id !== id));
  const addRss = () => setAdminRssPacks(prev => [...prev, { id: Date.now(), name: "100M Ресурсів", desc: "100M Їжі / Дерева", price: "1.00", base_price: "0.50", max_quantity: 10, bulk_min_qty: 0, bulk_price: "", auto_delivery_enabled: false }]);

  const updateGems = (id, field, value) => setAdminGemsRates(prev => prev.map(gem => gem.id === id ? { ...gem, [field]: value } : gem));
  const removeGem = (id) => setAdminGemsRates(prev => prev.filter(gem => gem.id !== id));
  const addGem = () => setAdminGemsRates(prev => [...prev, { id: Date.now(), range: "0 - 0M", rate: "0.00", base_price: "0.00" }]);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-[#0c1017] border border-white/[0.08] p-6 rounded-3xl shadow-2xl gap-4">
        <div>
          <h1 className="text-2xl font-black text-white mb-1 flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-gradient-to-br from-red-600/20 to-rose-600/10 border border-red-500/20 text-rose-500">
              <PackageOpen className="w-6 h-6" />
            </span>
            {t('admin.resources.title', 'Ресурси та Сапфіри')}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Налаштуйте опис, собівартість та роздрібні ціни. Після редагування обов'язково натисніть кнопку «Зберегти все»
          </p>
        </div>
        <button 
          onClick={handleSaveResourcesAndGems} 
          className="px-6 py-3.5 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-black text-sm rounded-2xl flex items-center justify-center gap-2 shadow-[0_0_18px_rgba(225,29,72,0.35)] transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Save className="w-5 h-5" /> {t('admin.resources.saveAllBtn', 'Зберегти все')}
        </button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* RSS PACKS */}
        <div className="bg-[#0c1017] border border-white/[0.08] rounded-3xl p-6 shadow-2xl flex flex-col">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/[0.06]">
            <h2 className="text-lg font-black text-white flex items-center gap-2.5">
              <PackageOpen className="w-5 h-5 text-emerald-400" /> {t('admin.resources.rssTitle', 'Паки Ресурсів')}
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                {adminRssPacks.length}
              </span>
            </h2>
            <button 
              onClick={addRss} 
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 rounded-xl font-bold text-xs transition-all"
            >
              <Plus className="w-4 h-4" /> {t('admin.resources.addBtn', 'Додати пак')}
            </button>
          </div>

          <div className="space-y-3.5 overflow-y-auto custom-scrollbar max-h-[600px] pr-1">
            {adminRssPacks.map((pack) => {
              const profit = (parseFloat(pack.price || 0) - parseFloat(pack.base_price || 0)).toFixed(2);
              const isProfitable = parseFloat(profit) >= 0;

              return (
                <div key={pack.id} className="bg-[#070b12] border border-white/[0.06] hover:border-red-500/30 p-4 rounded-2xl flex flex-col gap-3 transition-all group">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col flex-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.packNameLabel', 'Назва паку')}</label>
                      <input 
                        type="text" 
                        value={pack.name} 
                        onChange={(e) => updateRss(pack.id, 'name', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-red-500 rounded-xl px-3 py-2 text-white font-bold text-sm outline-none transition-colors" 
                      />
                    </div>
                    
                    <div className="flex flex-col w-24">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.costLabel', 'Собів-сть ($)')}</label>
                      <input 
                        type="number" 
                        step="0.01" 
                        value={pack.base_price || 0} 
                        onChange={(e) => updateRss(pack.id, 'base_price', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-red-500 rounded-xl px-2.5 py-2 text-slate-300 font-mono text-sm outline-none transition-colors" 
                      />
                    </div>

                    <div className="flex flex-col w-24">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.priceLabel', 'Ціна ($)')}</label>
                      <input 
                        type="number" 
                        step="0.01" 
                        value={pack.price} 
                        onChange={(e) => updateRss(pack.id, 'price', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-emerald-500 rounded-xl px-2.5 py-2 text-emerald-400 font-mono font-black text-sm outline-none transition-colors" 
                      />
                    </div>

                    <button 
                      onClick={() => removeRss(pack.id)} 
                      className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors mt-4"
                      title="Видалити"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Опис паку + Макс. банків за 1 замовлення */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="flex flex-col sm:col-span-9">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                        {t('admin.resources.packDescLabel', 'Опис паку (на сайті та в TG)')}
                      </label>
                      <input 
                        type="text" 
                        value={pack.desc || ''} 
                        placeholder="Опис паку (напр.: 100M Їжі, 50M Дерева...)"
                        onChange={(e) => updateRss(pack.id, 'desc', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-red-500 rounded-xl px-3 py-2 text-slate-300 font-medium text-xs outline-none transition-colors" 
                      />
                    </div>
                    <div className="flex flex-col sm:col-span-3">
                      <label className="text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1" title="Скільки банків клієнт може обрати за 1 раз (1 = лише по одному)">
                        Макс. банків
                      </label>
                      <input 
                        type="number" 
                        min="1"
                        max="50"
                        value={pack.max_quantity ?? 10} 
                        onChange={(e) => updateRss(pack.id, 'max_quantity', Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))} 
                        className="w-full bg-[#0c1017] border border-amber-500/30 focus:border-amber-400 rounded-xl px-3 py-2 text-amber-300 font-mono font-bold text-xs outline-none transition-colors" 
                      />
                    </div>
                  </div>

                  {/* ОПТОВА ЗНИЖКА ВІД КІЛЬКОСТІ */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0c1017]/70 border border-emerald-500/20 rounded-xl p-3">
                    <div className="flex flex-col sm:col-span-5">
                      <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1">
                        Опт від (шт., 0 = вимк.)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={pack.bulk_min_qty ?? 0}
                        placeholder="Напр. 6"
                        onChange={(e) => updateRss(pack.id, 'bulk_min_qty', Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0)))}
                        className="w-full bg-[#070b12] border border-white/[0.08] focus:border-emerald-500 rounded-xl px-3 py-2 text-white font-mono font-bold text-xs outline-none transition-colors"
                      />
                    </div>
                    <div className="flex flex-col sm:col-span-4">
                      <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-1">
                        Опт. ціна ($ / шт.)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={pack.bulk_price ?? ''}
                        placeholder="Напр. 0.50"
                        onChange={(e) => updateRss(pack.id, 'bulk_price', e.target.value)}
                        className="w-full bg-[#070b12] border border-white/[0.08] focus:border-emerald-500 rounded-xl px-3 py-2 text-emerald-400 font-mono font-black text-xs outline-none transition-colors"
                      />
                    </div>
                    <div className="flex flex-col justify-end sm:col-span-3">
                      {parseInt(pack.bulk_min_qty || 0, 10) > 0 && parseFloat(pack.bulk_price || 0) > 0 ? (() => {
                        const bProfit = (parseFloat(pack.bulk_price || 0) - parseFloat(pack.base_price || 0)).toFixed(2);
                        const bOk = parseFloat(bProfit) >= 0;
                        return (
                          <div className={`text-center text-[11px] font-mono font-black py-2 px-2 rounded-xl border ${
                            bOk ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/30' : 'bg-rose-950/50 text-rose-400 border-rose-500/40'
                          }`}>
                            {bOk ? '+' : ''}${bProfit} / шт
                          </div>
                        );
                      })() : (
                        <div className="text-center text-[10px] font-bold text-slate-500 py-2">
                          Знижка вимк.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* АВТОДОСТАВКА 24/7 (ON/OFF ПО ПАКУ) */}
                  <div className="flex items-center justify-between gap-3 bg-[#0c1017]/80 border border-white/[0.07] rounded-xl px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Zap
                        className={`w-4 h-4 flex-shrink-0 ${pack.auto_delivery_enabled ? 'text-emerald-400' : 'text-slate-500'}`}
                        strokeWidth={1.75}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white flex items-center gap-2 flex-wrap">
                          <span>Автодоставка 24/7</span>
                          {pack.auto_delivery_enabled && (
                            <span
                              className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                                Number(pack.auto_stock || 0) > 0
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              }`}
                            >
                              {Number(pack.auto_stock || 0) > 0
                                ? `Ключів: ${pack.auto_stock} шт.`
                                : 'Немає ключів (закрито)'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {pack.auto_delivery_enabled
                            ? 'Оплата монетами запускає миттєву відправку ключем із пулу'
                            : 'Звичайна ручна видача через оператора'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => updateRss(pack.id, 'auto_delivery_enabled', !pack.auto_delivery_enabled)}
                      className={`w-11 h-6 rounded-full transition-colors relative flex-shrink-0 cursor-pointer ${
                        pack.auto_delivery_enabled ? 'bg-emerald-500' : 'bg-slate-800'
                      }`}
                      aria-label="Перемкнути автодоставку"
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                          pack.auto_delivery_enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.04] text-xs">
                    <span className="text-[11px] text-slate-500">Чистий профіт з паку:</span>
                    <span className={`text-xs font-mono font-black px-2 py-0.5 rounded-full border ${
                      isProfitable 
                        ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/30' 
                        : 'bg-rose-950/40 text-rose-400 border-rose-500/30'
                    }`}>
                      {isProfitable ? '+' : ''}${profit} USD
                    </span>
                  </div>

                  {/* ⚠️ ЖИВІ ПОПЕРЕДЖЕННЯ ПРО ЗБИТОК ПРИ КЕШБЕКУ + РЕФЕРАЛЦІ */}
                  {(() => {
                    const retailCheck = evaluateLiveMargin(pack.price, pack.base_price, 'rss', loyaltyRates);
                    const hasBulk = parseInt(pack.bulk_min_qty || 0, 10) > 0 && parseFloat(pack.bulk_price || 0) > 0;
                    const bulkCheck = hasBulk ? evaluateLiveMargin(pack.bulk_price, pack.base_price, 'rss', loyaltyRates) : null;
                    const showRetailWarn = retailCheck && retailCheck.level !== 'ok';
                    const showBulkWarn = bulkCheck && bulkCheck.level !== 'ok';
                    if (!showRetailWarn && !showBulkWarn) return null;

                    return (
                      <div className="space-y-1.5 pt-1">
                        {showRetailWarn && (
                          <div className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold leading-snug ${
                            retailCheck.level === 'critical'
                              ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                              : 'bg-amber-950/35 border-amber-500/35 text-amber-300'
                          }`}>
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              Роздріб у мінусі від <strong>{retailCheck.firstLossCb || retailCheck.firstLossFull}</strong> (макс. збиток {retailCheck.worstFull.toFixed(2)}$). Безпечна ціна: від <strong>${retailCheck.minPriceCb.toFixed(2)}</strong> (КБ) / <strong>${retailCheck.minPriceFull.toFixed(2)}</strong> (+реф).
                            </span>
                          </div>
                        )}
                        {showBulkWarn && (
                          <div className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold leading-snug ${
                            bulkCheck.level === 'critical'
                              ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                              : 'bg-amber-950/35 border-amber-500/35 text-amber-300'
                          }`}>
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              Оптова ціна ({pack.bulk_min_qty}+ шт.) у мінусі від <strong>{bulkCheck.firstLossCb || bulkCheck.firstLossFull}</strong> ({bulkCheck.worstFull.toFixed(2)}$/шт). Щоб не йти в мінус — став від <strong>${bulkCheck.minPriceCb.toFixed(2)}</strong> (КБ) / <strong>${bulkCheck.minPriceFull.toFixed(2)}</strong> (+реф).
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>

        {/* GEMS RATES */}
        <div className="bg-[#0c1017] border border-white/[0.08] rounded-3xl p-6 shadow-2xl flex flex-col">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/[0.06]">
            <h2 className="text-lg font-black text-white flex items-center gap-2.5">
              <Gem className="w-5 h-5 text-blue-400" /> {t('admin.resources.gemsTitle', 'Курси Сапфірів (Gems)')}
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {adminGemsRates.length}
              </span>
            </h2>
            <button 
              onClick={addGem} 
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/20 rounded-xl font-bold text-xs transition-all"
            >
              <Plus className="w-4 h-4" /> {t('admin.resources.addBtn', 'Додати діапазон')}
            </button>
          </div>

          <div className="space-y-3.5 overflow-y-auto custom-scrollbar max-h-[600px] pr-1">
            {adminGemsRates.map((gem) => {
              const profit = (parseFloat(gem.rate || 0) - parseFloat(gem.base_price || 0)).toFixed(2);
              const isProfitable = parseFloat(profit) >= 0;

              return (
                <div key={gem.id} className="bg-[#070b12] border border-white/[0.06] hover:border-red-500/30 p-4 rounded-2xl flex flex-col gap-3 transition-all group">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col flex-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.rangeLabel', 'Діапазон / К-сть')}</label>
                      <input 
                        type="text" 
                        value={gem.range} 
                        onChange={(e) => updateGems(gem.id, 'range', e.target.value)} 
                        placeholder="0 - 1b або 1b - 2.5b"
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-red-500 rounded-xl px-3 py-2 text-white font-bold text-sm outline-none transition-colors" 
                      />
                    </div>

                    <div className="flex flex-col w-24">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.costLabel', 'Собів-сть ($)')}</label>
                      <input 
                        type="number" 
                        step="0.01" 
                        value={gem.base_price || 0} 
                        onChange={(e) => updateGems(gem.id, 'base_price', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-red-500 rounded-xl px-2.5 py-2 text-slate-300 font-mono text-sm outline-none transition-colors" 
                      />
                    </div>

                    <div className="flex flex-col w-24">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{t('admin.resources.priceLabel', 'Курс ($)')}</label>
                      <input 
                        type="number" 
                        step="0.01" 
                        value={gem.rate} 
                        onChange={(e) => updateGems(gem.id, 'rate', e.target.value)} 
                        className="w-full bg-[#0c1017] border border-white/[0.08] focus:border-blue-500 rounded-xl px-2.5 py-2 text-blue-400 font-mono font-black text-sm outline-none transition-colors" 
                      />
                    </div>

                    <button 
                      onClick={() => removeGem(gem.id)} 
                      className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors mt-4"
                      title="Видалити"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* АВТОДОСТАВКА 24/7 (ON/OFF ПО ПАКУ) */}
                  <div className="flex items-center justify-between gap-3 bg-[#0c1017]/80 border border-white/[0.07] rounded-xl px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Zap
                        className={`w-4 h-4 flex-shrink-0 ${pack.auto_delivery_enabled ? 'text-emerald-400' : 'text-slate-500'}`}
                        strokeWidth={1.75}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white flex items-center gap-2 flex-wrap">
                          <span>Автодоставка 24/7</span>
                          {pack.auto_delivery_enabled && (
                            <span
                              className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                                Number(pack.auto_stock || 0) > 0
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              }`}
                            >
                              {Number(pack.auto_stock || 0) > 0
                                ? `Ключів: ${pack.auto_stock} шт.`
                                : 'Немає ключів (закрито)'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {pack.auto_delivery_enabled
                            ? 'Оплата монетами запускає миттєву відправку ключем із пулу'
                            : 'Звичайна ручна видача через оператора'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => updateRss(pack.id, 'auto_delivery_enabled', !pack.auto_delivery_enabled)}
                      className={`w-11 h-6 rounded-full transition-colors relative flex-shrink-0 cursor-pointer ${
                        pack.auto_delivery_enabled ? 'bg-emerald-500' : 'bg-slate-800'
                      }`}
                      aria-label="Перемкнути автодоставку"
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${
                          pack.auto_delivery_enabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.04] text-xs">
                    <span className="text-[11px] text-slate-500">Маржа з 100k:</span>
                    <span className={`text-xs font-mono font-black px-2 py-0.5 rounded-full border ${
                      isProfitable 
                        ? 'bg-blue-950/40 text-blue-400 border-blue-500/30' 
                        : 'bg-rose-950/40 text-rose-400 border-rose-500/30'
                    }`}>
                      {isProfitable ? '+' : ''}${profit} USD
                    </span>
                  </div>

                  {(() => {
                    const gemCheck = evaluateLiveMargin(gem.rate, gem.base_price, 'gems', loyaltyRates);
                    if (!gemCheck || gemCheck.level === 'ok') return null;
                    return (
                      <div className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold leading-snug ${
                        gemCheck.level === 'critical'
                          ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                          : 'bg-amber-950/35 border-amber-500/35 text-amber-300'
                      }`}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Курс у мінусі від <strong>{gemCheck.firstLossCb || gemCheck.firstLossFull}</strong>. Безпечний курс: від <strong>${gemCheck.minPriceCb.toFixed(2)}</strong> (КБ) / <strong>${gemCheck.minPriceFull.toFixed(2)}</strong> (+реф).
                        </span>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
};

export default AdminResources;