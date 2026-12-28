import React, { useState, useEffect, useCallback } from 'react';
import {
  KeyRound,
  RefreshCw,
  Plus,
  Trash2,
  Power,
  FlaskConical,
  Play,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Activity,
  Loader2,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiGet, apiPost, apiPut, apiDelete, handleApiError } from '../../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../../config/api';

const AdminAutoRss = ({ fetchResourcesAndGems }) => {
  const [overview, setOverview] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTogglingDryRun, setIsTogglingDryRun] = useState(false);

  // Import keys form
  const [selectedResourceId, setSelectedResourceId] = useState('');
  const [rawKeysInput, setRawKeysInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importReport, setImportReport] = useState(null);

  // Dry-run simulator
  const [simResourceId, setSimResourceId] = useState('');
  const [simTargetsText, setSimTargetsText] = useState('[R4x]BulldogUA K:1098 X:206 Y:550');
  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState(null);

  // Live status check cache
  const [liveStatusById, setLiveStatusById] = useState({});
  const [checkingLiveId, setCheckingLiveId] = useState(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiGet(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_OVERVIEW));
      setOverview(data);
      const resources = data?.resources || [];
      if (resources.length > 0) {
        const defaultRes = resources.find((r) => r.auto_delivery_enabled) || resources[0];
        setSelectedResourceId((prev) => prev || String(defaultRes.id));
        setSimResourceId((prev) => prev || String(defaultRes.id));
      }
    } catch (error) {
      handleApiError(error, 'Не вдалося завантажити дані автодоставки');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleToggleDryRunMode = async () => {
    if (!overview) return;
    setIsTogglingDryRun(true);
    try {
      const nextVal = !overview.auto_rss_dry_run;
      const res = await apiPut(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_DRY_RUN_MODE), {
        auto_rss_dry_run: nextVal,
      });
      setOverview((prev) => ({ ...prev, auto_rss_dry_run: Boolean(res?.auto_rss_dry_run) }));
      toast.success(
        nextVal
          ? 'Тестовий режим (Dry-Run) увімкнено — ключі не списуватимуться'
          : 'Бойовий режим активний — ключі будуть використовуватись реально'
      );
    } catch (error) {
      handleApiError(error, 'Не вдалося змінити режим');
    } finally {
      setIsTogglingDryRun(false);
    }
  };

  const handleSyncKeys = async () => {
    setIsSyncing(true);
    const toastId = toast.loading('Перевірка балансу активних ключів...');
    try {
      const res = await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_SYNC_KEYS), {});
      toast.success(`Синхронізовано ключів: ${res?.synced ?? 0}`, { id: toastId });
      await loadOverview();
      if (fetchResourcesAndGems) fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, 'Помилка синхронізації ключів');
      toast.dismiss(toastId);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportKeys = async (e) => {
    e.preventDefault();
    if (!selectedResourceId) {
      toast.error('Оберіть пак ресурсів');
      return;
    }
    if (!rawKeysInput.trim()) {
      toast.error('Вставте посилання або коди ключів');
      return;
    }
    setIsImporting(true);
    setImportReport(null);
    const toastId = toast.loading('Перевірка ключів без списання...');
    try {
      const res = await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_IMPORT_KEYS), {
        resource_id: parseInt(selectedResourceId, 10),
        raw_input: rawKeysInput,
      });
      setImportReport(res);
      setRawKeysInput('');
      toast.success(
        `Додано: ${res?.added ?? 0}, оновлено: ${res?.updated ?? 0}${res?.errors ? `, помилок: ${res.errors}` : ''}`,
        { id: toastId }
      );
      await loadOverview();
      if (fetchResourcesAndGems) fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, 'Не вдалося імпортувати ключі');
      toast.dismiss(toastId);
    } finally {
      setIsImporting(false);
    }
  };

  const handleToggleKey = async (keyId) => {
    try {
      await apiPut(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_TOGGLE_KEY(keyId)), {});
      await loadOverview();
      if (fetchResourcesAndGems) fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, 'Помилка зміни статусу ключа');
    }
  };

  const handleReassignKey = async (keyId, newResourceId) => {
    try {
      await apiPut(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_REASSIGN_KEY(keyId)), {
        resource_id: newResourceId ? parseInt(newResourceId, 10) : null,
      });
      toast.success('Прив’язку ключа до паку оновлено');
      await loadOverview();
      if (fetchResourcesAndGems) fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, 'Не вдалося перепризначити ключ');
    }
  };

  const handleDeleteKey = async (keyId, maskedCode) => {
    if (!window.confirm(`Видалити ключ ${maskedCode} з пулу?`)) return;
    try {
      await apiDelete(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_DELETE_KEY(keyId)));
      toast.success(`Ключ ${maskedCode} видалено`);
      await loadOverview();
      if (fetchResourcesAndGems) fetchResourcesAndGems();
    } catch (error) {
      handleApiError(error, 'Помилка видалення ключа');
    }
  };

  const handleRunSimulation = async (e) => {
    e.preventDefault();
    if (!simResourceId) {
      toast.error('Оберіть пак для тесту');
      return;
    }
    const lines = simTargetsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      toast.error('Введіть хоча б один рядок з координатами');
      return;
    }
    setIsSimulating(true);
    try {
      const res = await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_TEST_DRY_RUN), {
        resource_id: parseInt(simResourceId, 10),
        targets: lines,
      });
      setSimResult(res);
    } catch (error) {
      handleApiError(error, 'Помилка симуляції');
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCheckLiveStatus = async (deliveryId) => {
    setCheckingLiveId(deliveryId);
    try {
      const res = await apiGet(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_DELIVERY_STATUS(deliveryId)));
      setLiveStatusById((prev) => ({ ...prev, [deliveryId]: res }));
    } catch (error) {
      handleApiError(error, 'Не вдалося отримати статус доставки');
    } finally {
      setCheckingLiveId(null);
    }
  };

  const handleRetryOrder = async (orderId) => {
    const toastId = toast.loading(`Повторна відправка для замовлення #${orderId}...`);
    try {
      await apiPost(getFullUrl(API_ENDPOINTS.ADMIN_AUTO_RSS_DISPATCH_ORDER(orderId)), {
        only_failed: true,
      });
      toast.success(`Повторну відправку запущено для #${orderId}`, { id: toastId });
      setTimeout(() => loadOverview(), 2000);
    } catch (error) {
      handleApiError(error, 'Помилка запуску повторної відправки');
      toast.dismiss(toastId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
      </div>
    );
  }

  const resources = overview?.resources || [];
  const keys = overview?.keys || [];
  const deliveries = overview?.deliveries || [];
  const isDryRun = Boolean(overview?.auto_rss_dry_run);

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header & Global Dry-Run Switch */}
      <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-[18px] h-[18px] text-slate-400" strokeWidth={1.75} />
            <h1 className="text-xl font-semibold text-white">Автодоставка ресурсів 24/7</h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border ${
                isDryRun
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isDryRun ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              <span>{isDryRun ? 'Тестовий режим (Dry-Run)' : 'Бойовий режим'}</span>
            </span>
          </div>
          <p className="text-sm text-slate-400">
            Керування пулом ключів, автоматичний перехід між ключами та перевірка координат без списання
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSyncKeys}
            className="h-10 px-4 rounded-xl bg-[#070b12] hover:bg-white/[0.04] border border-white/[0.08] text-slate-200 text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-slate-400 ${isSyncing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            <span>Оновити залишки</span>
          </button>

          <button
            type="button"
            disabled={isTogglingDryRun}
            onClick={handleToggleDryRunMode}
            className={`h-10 px-4 rounded-xl border text-xs font-medium inline-flex items-center gap-2 transition-colors duration-150 disabled:opacity-50 cursor-pointer ${
              isDryRun
                ? 'bg-amber-500/15 hover:bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-[#070b12] hover:bg-white/[0.04] border-white/[0.08] text-slate-200'
            }`}
          >
            <FlaskConical className="w-4 h-4" strokeWidth={1.75} />
            <span>{isDryRun ? 'Вимкнути Dry-Run' : 'Увімкнути Dry-Run'}</span>
          </button>
        </div>
      </div>

      {/* Summary Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl p-5">
          <div className="text-xs text-slate-400 mb-1">Доступно банків у пулі</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-white">
            {overview?.total_remaining_uses ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">Сума по всіх активних ключах</div>
        </div>

        <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl p-5">
          <div className="text-xs text-slate-400 mb-1">Активних ключів</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-white">
            {overview?.active_keys_count ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">Всього у базі: {keys.length}</div>
        </div>

        <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl p-5">
          <div className="text-xs text-slate-400 mb-1">Паки з автодоставкою</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-white">
            {resources.filter((r) => r.auto_delivery_enabled).length} / {resources.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Перемикається у вкладці «Ресурси»</div>
        </div>
      </div>

      {/* Main 2-column grid: Import Keys + Safe Dry-Run Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Import Keys Card */}
        <form
          onSubmit={handleImportKeys}
          className="lg:col-span-5 bg-[#0c1017] border border-white/[0.08] rounded-2xl p-6 space-y-4 flex flex-col"
        >
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-white">Додати ключі у пул</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Вставте повні посилання з параметром коду або самі коди по одному в рядок. Кожен ключ перевіряється без списання
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">Прив’язати до паку ресурсів</label>
            <select
              value={selectedResourceId}
              onChange={(e) => setSelectedResourceId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#070b12] border border-white/[0.08] focus:border-slate-500 text-sm text-white outline-none transition-colors"
            >
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.id} — {r.name} ({r.desc ? `${r.desc.trim().slice(0, 26)} • ` : ''}${r.price} • {r.auto_delivery_enabled ? `Авто ON • ${r.auto_stock} шт.` : 'Авто OFF'})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 flex-1">
            <label className="block text-xs font-medium text-slate-300">Посилання або коди ключів</label>
            <textarea
              rows={4}
              value={rawKeysInput}
              onChange={(e) => setRawKeysInput(e.target.value)}
              placeholder={'https://.../?code=QT-XXXX-XXXX\nQT-YYYY-YYYY'}
              className="w-full p-3 rounded-xl bg-[#070b12] border border-white/[0.08] focus:border-slate-500 text-xs font-mono text-slate-200 outline-none resize-none transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={isImporting}
            className="w-full h-10 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
          >
            {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" strokeWidth={2} />}
            <span>{isImporting ? 'Перевірка ключів...' : 'Перевірити та додати ключі'}</span>
          </button>

          {importReport?.results?.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/[0.06]">
              {importReport.results.map((r, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                    r.ok
                      ? 'bg-emerald-500/[0.06] border-emerald-500/25 text-emerald-300'
                      : 'bg-rose-500/[0.08] border-rose-500/30 text-rose-300'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-mono font-medium">{r.masked_code}</div>
                    {r.ok ? (
                      <div className="text-[11px] text-slate-300">
                        Пак {r.pack_code || '—'} • залишок {r.remaining_uses} / {r.max_uses}
                        {r.pack_mismatch && (
                          <span className="text-amber-300 block mt-0.5">
                            Увага: тип паку ключа ({r.pack_code}) відрізняється від назви обраного товару
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px]">{r.error}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>

        {/* Safe Dry-Run Simulator Card */}
        <div className="lg:col-span-7 bg-[#0c1017] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                <h2 className="text-base font-semibold text-white">Безпечний тест (Dry-Run симулятор)</h2>
              </div>
              <p className="text-xs text-slate-400">
                Перевіряє парсер координат, автовиправлення дужки «[» та перехід між ключами. Реальний ключ не списується
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setSimTargetsText(
                  '[R4x]BulldogUA K:1098 X:206 Y:550\nR4x]BulldogUA k:1098 x:206 y:550\n[R4x]BulldogUA K:1098 X:206 Y:550'
                )
              }
              className="h-8 px-3 rounded-lg bg-[#070b12] hover:bg-white/[0.04] border border-white/[0.08] text-[11px] text-slate-300 transition-colors self-start cursor-pointer"
            >
              Приклад 3 банки
            </button>
          </div>

          <form onSubmit={handleRunSimulation} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Пак для тесту</label>
                <select
                  value={simResourceId}
                  onChange={(e) => setSimResourceId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#070b12] border border-white/[0.08] text-sm text-white outline-none"
                >
                  {resources.map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.id} — {r.name} ({r.desc ? `${r.desc.trim().slice(0, 20)} • ` : ''}залишок: {r.auto_stock})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-7 flex items-end">
                <button
                  type="submit"
                  disabled={isSimulating}
                  className="w-full h-10 rounded-xl bg-[#161c26] hover:bg-[#1e2633] border border-white/[0.1] text-white text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-50 cursor-pointer"
                >
                  {isSimulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />}
                  <span>Запустити симуляцію (0 списаних ключів)</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Рядки координат (по одному банку на рядок)
              </label>
              <textarea
                rows={3}
                value={simTargetsText}
                onChange={(e) => setSimTargetsText(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#070b12] border border-white/[0.08] focus:border-slate-500 text-xs font-mono text-slate-200 outline-none resize-none transition-colors"
                placeholder="[R4x]BulldogUA K:1098 X:206 Y:550"
              />
            </div>
          </form>

          {simResult && (
            <div className="space-y-3 pt-3 border-t border-white/[0.06]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono">
                    Ключів списано: 0
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Пауза 10с між банками • ~{simResult.estimated_duration_seconds}с</span>
                  </span>
                </div>
                <span
                  className={`font-medium ${
                    simResult.allocation?.sufficient ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {simResult.allocation?.sufficient
                    ? `Пул достатній (${simResult.allocation.total_available} доступно)`
                    : `Нестача ключів: не вистачає ${simResult.allocation?.shortfall ?? 0} шт.`}
                </span>
              </div>

              {/* Rollover breakdown */}
              {simResult.allocation?.allocations?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {simResult.allocation.allocations.map((a) => (
                    <div
                      key={a.key_id}
                      className="px-2.5 py-1.5 rounded-lg bg-[#070b12] border border-white/[0.07] text-[11px] font-mono tabular-nums text-slate-300"
                    >
                      {a.masked_code}: візьме {a.take_uses} ({a.remaining_before} → {a.remaining_after})
                    </div>
                  ))}
                </div>
              )}

              {/* Bank-by-bank table */}
              <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#070b12] text-slate-400 border-b border-white/[0.06]">
                    <tr>
                      <th className="py-2 px-3 font-medium">#</th>
                      <th className="py-2 px-3 font-medium">Розпізнаний замок</th>
                      <th className="py-2 px-3 font-medium">Ключ</th>
                      <th className="py-2 px-3 font-medium text-right">Затримка</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {(simResult.banks || []).map((b) => (
                      <tr key={b.bank_index} className="bg-[#0c1017]">
                        <td className="py-2 px-3 font-mono text-slate-400 tabular-nums">{b.bank_index}</td>
                        <td className="py-2 px-3">
                          {b.ok ? (
                            <div className="space-y-0.5">
                              <div className="font-mono text-slate-100">{b.data?.formatted}</div>
                              {b.warnings?.includes('auto_fixed_open_bracket') && (
                                <div className="text-[11px] text-amber-300">Автоматично додано «[»</div>
                              )}
                            </div>
                          ) : (
                            <div className="text-rose-400">{b.error_uk}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-300">
                          {b.would_use_key || <span className="text-rose-400">Немає ключа</span>}
                        </td>
                        <td className="py-2 px-3 font-mono text-right text-slate-400 tabular-nums">
                          +{b.delay_seconds}с
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Key Pool Table */}
      <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Пул ключів</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{keys.length} записів</span>
        </div>

        {keys.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            У пулі ще немає ключів. Додайте перший ключ у формі вище
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#070b12] text-slate-400 border-b border-white/[0.06]">
                <tr>
                  <th className="py-3 px-4 font-medium">Ключ</th>
                  <th className="py-3 px-4 font-medium">Пак на сайті</th>
                  <th className="py-3 px-4 font-medium">Тип паку</th>
                  <th className="py-3 px-4 font-medium text-right">Залишок</th>
                  <th className="py-3 px-4 font-medium">Статус</th>
                  <th className="py-3 px-4 font-medium text-right">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {keys.map((k) => (
                  <tr key={k.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-100">{k.masked_code}</td>
                    <td className="py-3 px-4 text-slate-200">
                      <select
                        value={k.resource_id ?? ''}
                        onChange={(e) => handleReassignKey(k.id, e.target.value)}
                        className="h-8 px-2.5 rounded-lg bg-[#070b12] border border-white/[0.08] focus:border-slate-500 text-xs text-slate-200 outline-none max-w-[220px]"
                      >
                        <option value="">Не прив’язано</option>
                        {resources.map((r) => (
                          <option key={r.id} value={r.id}>
                            #{r.id} {r.name} {r.desc ? `(${r.desc.trim().slice(0, 22)})` : ''} — ${r.price}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">
                      <span>{k.pack_code || '—'}</span>
                      {k.pack_mismatch && (
                        <span className="ml-2 inline-flex items-center gap-1 text-amber-300 font-sans">
                          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Невідповідність</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-right tabular-nums">
                      <span className={k.remaining_uses > 0 ? 'text-emerald-400 font-medium' : 'text-slate-500'}>
                        {k.remaining_uses}
                      </span>
                      <span className="text-slate-500"> / {k.max_uses}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            k.is_active && k.remaining_uses > 0
                              ? 'bg-emerald-400'
                              : k.remaining_uses <= 0
                                ? 'bg-slate-600'
                                : 'bg-amber-400'
                          }`}
                        />
                        <span>
                          {k.remaining_uses <= 0 ? 'Вичерпано' : k.is_active ? 'Активний' : 'Пауза'}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleKey(k.id)}
                          className="h-8 w-8 rounded-lg bg-[#070b12] hover:bg-white/[0.06] border border-white/[0.08] text-slate-300 inline-flex items-center justify-center transition-colors cursor-pointer"
                          title={k.is_active ? 'Поставити на паузу' : 'Активувати'}
                        >
                          <Power className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteKey(k.id, k.masked_code)}
                          className="h-8 w-8 rounded-lg bg-[#070b12] hover:bg-rose-500/15 border border-white/[0.08] text-slate-400 hover:text-rose-400 inline-flex items-center justify-center transition-colors cursor-pointer"
                          title="Видалити ключ"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Deliveries Log Table */}
      <div className="bg-[#0c1017] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Журнал автодоставок</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">Останні {deliveries.length}</span>
        </div>

        {deliveries.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Історія автодоставок порожня
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#070b12] text-slate-400 border-b border-white/[0.06]">
                <tr>
                  <th className="py-3 px-4 font-medium">Замовлення</th>
                  <th className="py-3 px-4 font-medium">Отримувач</th>
                  <th className="py-3 px-4 font-medium">Ключ / ID</th>
                  <th className="py-3 px-4 font-medium">Статус</th>
                  <th className="py-3 px-4 font-medium text-right">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {deliveries.map((d) => {
                  const live = liveStatusById[d.id];
                  const liveTask = live?.tasks?.[0];

                  return (
                    <tr key={d.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        #{d.order_id} <span className="text-slate-500">• банк #{d.bank_index}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-100">{d.target_formatted}</div>
                        <div className="text-[11px] text-slate-500">{d.resource_name}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400">
                        <div>{d.masked_key}</div>
                        {d.provider_order_no && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[160px]" title={d.provider_order_no}>
                            {d.provider_order_no}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1">
                          {d.status === 'accepted' && (
                            <span className="inline-flex items-center gap-1.5 text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Прийнято</span>
                            </span>
                          )}
                          {d.status === 'dry_run' && (
                            <span className="inline-flex items-center gap-1.5 text-amber-300">
                              <FlaskConical className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Dry-Run (тест)</span>
                            </span>
                          )}
                          {d.status === 'failed' && (
                            <span className="inline-flex items-center gap-1.5 text-rose-400">
                              <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Помилка</span>
                            </span>
                          )}
                          {d.status === 'sending' && (
                            <span className="text-slate-300">Відправка...</span>
                          )}
                          {d.error_message && (
                            <span className="text-[11px] text-rose-300 max-w-xs break-words">{d.error_message}</span>
                          )}
                          {liveTask && (
                            <span className="text-[11px] font-mono text-emerald-300">
                              Live: {liveTask.status} ({liveTask.percentComplete ?? 0}%)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {d.status === 'accepted' && d.provider_order_no && (
                            <button
                              type="button"
                              disabled={checkingLiveId === d.id}
                              onClick={() => handleCheckLiveStatus(d.id)}
                              className="h-8 px-2.5 rounded-lg bg-[#070b12] hover:bg-white/[0.06] border border-white/[0.08] text-slate-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              title="Перевірити прогрес доставки"
                            >
                              {checkingLiveId === d.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Activity className="w-3.5 h-3.5" strokeWidth={1.75} />
                              )}
                              <span>Прогрес</span>
                            </button>
                          )}
                          {d.status === 'failed' && (
                            <button
                              type="button"
                              onClick={() => handleRetryOrder(d.order_id)}
                              className="h-8 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Повторити</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminAutoRss;
