import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, Plus, Minus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useCart } from '../context/CartContext';
import { useCurrency } from '../context/CurrencyContext';

const OrderModal = ({ isOpen, onClose, product, type }) => {
  const { t } = useTranslation();
  const { addToCart, addManyToCart } = useCart();
  const { formatAmount } = useCurrency();

  const maxBanks = type === 'rss'
    ? Math.max(1, Math.min(parseInt(product?.max_quantity, 10) || 10, 50))
    : 1;

  const bulkMinQty = type === 'rss' ? Math.max(0, parseInt(product?.bulk_min_qty, 10) || 0) : 0;
  const bulkPrice = type === 'rss' ? (parseFloat(product?.bulk_price) || 0) : 0;
  const hasBulkTier = bulkMinQty > 0 && bulkPrice > 0;

  const [bankCount, setBankCount] = useState(1);
  const [bankEntries, setBankEntries] = useState(['']);

  const [formData, setFormData] = useState({
    rssData: '', // 🔥 Єдине поле для ресурсів
    nickname: '',
    guild: '',
    might: '',
    amount: 100000,
    itemToBuy: ''
  });

  // Скидаємо форму і підтягуємо дані при відкритті модалки
  useEffect(() => {
    if (isOpen && product) {
      setBankCount(1);
      setBankEntries([product.prefilledData || '']);
      setFormData(prev => ({
        ...prev,
        rssData: product.prefilledData || ''
      }));
    }
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const handleBankCountChange = (nextCount) => {
    const clamped = Math.max(1, Math.min(maxBanks, nextCount));
    setBankCount(clamped);
    setBankEntries(prev => {
      if (clamped > prev.length) {
        return [...prev, ...Array(clamped - prev.length).fill('')];
      }
      return prev.slice(0, clamped);
    });
  };

  const handleBankEntryChange = (idx, value) => {
    setBankEntries(prev => prev.map((entry, i) => (i === idx ? value : entry)));
  };

  const unitPrice = parseFloat(product.price || product.rate || product.base_price || 0);
  const isBulkActive = hasBulkTier && bankCount >= bulkMinQty;
  const effectiveUnitPrice = isBulkActive ? bulkPrice : unitPrice;
  const totalRssPrice = effectiveUnitPrice * bankCount;
  const bulkSavings = isBulkActive ? Math.max(0, (unitPrice - bulkPrice) * bankCount) : 0;
  const productName = product?.name || product?.title || 'Товар';

  const handleSubmit = (e) => {
    e.preventDefault();

    if (type === 'rss') {
      const cleanedEntries = bankEntries.slice(0, bankCount).map((entry) => entry.trim());
      if (cleanedEntries.some((entry) => !entry)) {
        toast.error(t('orderModal.fillAllBanks', 'Заповніть дані для кожного банку!'));
        return;
      }

      const cartItems = cleanedEntries.map((rssVal, idx) => ({
        product: product,
        type: type,
        userData: {
          ...formData,
          rssData: bankCount > 1
            ? `${t('orderModal.bankNum', { num: idx + 1, defaultValue: `Банк #${idx + 1}` })}: ${rssVal}`
            : rssVal,
        },
        price: product.price || product.rate || product.base_price || 0,
      }));

      if (cartItems.length === 1) {
        addToCart(cartItems[0]);
      } else {
        addManyToCart(cartItems);
      }

      toast.success(
        bankCount > 1
          ? `${t('special_page.addedSuccess', 'Додано до кошика!')} (${bankCount} ${t('orderModal.pcs', 'шт.')})`
          : t('special_page.addedSuccess', 'Додано до кошика!')
      );
      setBankCount(1);
      setBankEntries(['']);
      setFormData({ rssData: '', nickname: '', guild: '', might: '', amount: 100000, itemToBuy: '' });
      onClose();
      return;
    }

    // Передаємо єдиний об'єкт у кошик (для gems та інших)
    const cartItem = {
      product: product,
      type: type,
      userData: formData,
      price: product.price || product.rate || product.base_price || 0
    };

    addToCart(cartItem);
    
    toast.success(t('special_page.addedSuccess', 'Додано до кошика!'));
    setFormData({ rssData: '', nickname: '', guild: '', might: '', amount: 100000, itemToBuy: '' });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Overlay - затемнення фону */}
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose}></div>
      
      {/* Вміст вікна */}
      <div translate="no" className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-6 overflow-y-auto max-h-[90vh] animate-in fade-in zoom-in-95 duration-200 notranslate">
        
        <button 
          onClick={onClose} 
          className="absolute top-4 right-4 text-slate-400 hover:text-white bg-slate-800 hover:bg-rose-500 rounded-full p-1.5 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-6 pr-8 border-b border-slate-800 pb-4 flex items-center gap-2 flex-wrap">
          <span>{t('orderModal.title', { name: '' }).replace(/:\s*$/, '') || 'Оформлення'}:</span>
          <span className={type === 'rss' ? 'text-amber-400' : 'text-blue-400'}>{productName}</span>
        </h2>

        <form translate="no" onSubmit={handleSubmit} className="space-y-5 notranslate">
          
          {/* ============================================== */}
          {/* ФОРМА ДЛЯ РЕСУРСІВ (RSS) */}
          {/* ============================================== */}
          {type === 'rss' ? (
            <>
              {/* 🔥 ПОПЕРЕДЖЕННЯ ПРО FORT ТА ГІЛЬДІЮ 🔥 */}
              <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-amber-400 text-sm font-bold leading-snug">
                  {t('orderModal.rssWarningFull', '⚠️ Гравець має бути подалі від Fort та знаходитись у відкритій гільдії (більше 20 місць без ліміту по міці) у себе в королівстві!')}
                </p>
              </div>

              {/* ВИБІР КІЛЬКОСТІ БАНКІВ */}
              {maxBanks > 1 && (
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-300 uppercase tracking-wide">
                        {t('orderModal.banksQuantity', 'Кількість банків')}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {t('orderModal.maxBanksHint', { max: maxBanks, defaultValue: `Максимум за 1 раз: ${maxBanks} шт.` })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleBankCountChange(bankCount - 1)}
                        disabled={bankCount <= 1}
                        className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center border border-slate-700 transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center font-black text-lg text-amber-400 font-mono">
                        {bankCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBankCountChange(bankCount + 1)}
                        disabled={bankCount >= maxBanks}
                        className="w-9 h-9 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center shadow-sm transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {hasBulkTier && (
                    isBulkActive ? (
                      <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-bold flex items-center justify-between gap-2">
                        <span>{t('orderModal.bulkActive', { price: formatAmount(bulkPrice), defaultValue: `🎉 Опт активний: ${formatAmount(bulkPrice)} / шт.` })}</span>
                        {bulkSavings > 0 && (
                          <span className="text-emerald-300 font-black">-{formatAmount(bulkSavings)}</span>
                        )}
                      </div>
                    ) : (
                      <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-bold">
                        {t('orderModal.bulkHint', {
                          min: bulkMinQty,
                          price: formatAmount(bulkPrice),
                          more: bulkMinQty - bankCount,
                          defaultValue: `🔥 Від ${bulkMinQty} шт. — ціна ${formatAmount(bulkPrice)} / шт. (додайте ще ${bulkMinQty - bankCount} шт.)`
                        })}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* ОКРЕМІ ПОЛЯ ДЛЯ КОЖНОГО БАНКУ */}
              <div className="space-y-3">
                {bankEntries.slice(0, bankCount).map((entryValue, idx) => (
                  <div key={idx} className="animate-in fade-in slide-in-from-top-1 duration-200">
                    <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-wide">
                      {bankCount > 1
                        ? `${t('orderModal.bankNum', { num: idx + 1, defaultValue: `Банк #${idx + 1}` })} — ${t('orderModal.rssDataLabel', 'Ваші дані (Гільдія, Нікнейм, Координати)')}`
                        : t('orderModal.rssDataLabel', 'Ваші дані (Гільдія, Нікнейм, Координати)')}
                    </label>
                    <input 
                      required
                      placeholder={t('orderModal.rssPlaceholder', '[xxx]name123 K:1111 X:111 Y:111')}
                      className="w-full bg-slate-950 border-2 border-slate-800 hover:border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all font-mono text-sm placeholder:text-slate-600"
                      onChange={(e) => handleBankEntryChange(idx, e.target.value)}
                      value={entryValue}
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            /* ============================================== */
            /* ФОРМА ДЛЯ САМОЦВІТІВ ТА ІНШОГО (GEMS)          */
            /* ============================================== */
            <>
              {/* Нікнейм */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">
                  {t('orderModal.nickname', 'Нікнейм (нік)')}
                </label>
                <input 
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  onChange={(e) => setFormData({...formData, nickname: e.target.value})}
                  value={formData.nickname}
                />
              </div>

              {/* Гільдія */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">
                  {t('orderModal.guild', 'Гільдія')}
                </label>
                <input 
                  required
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  onChange={(e) => setFormData({...formData, guild: e.target.value})}
                  value={formData.guild}
                />
              </div>

              {/* Міць */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">
                  {t('order.might', 'Міць акаунта')}
                </label>
                <input 
                  required
                  type="number"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  onChange={(e) => setFormData({...formData, might: e.target.value})}
                  value={formData.might}
                />
              </div>

              {/* Кількість */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">
                  {t('order.gemsAmount', 'Кількість самоцвітів')}
                </label>
                <input 
                  required
                  type="number"
                  step="100000"
                  min="100000"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-mono"
                  onChange={(e) => setFormData({...formData, amount: e.target.value})}
                  value={formData.amount}
                />
              </div>

              {/* Товари */}
              <div>
                <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wide">
                  {t('order.gemsItem', 'Що саме купити (Товари)')}
                </label>
                <input 
                  required
                  placeholder={t('orderModal.gemsItemPlaceholder', 'Наприклад: 3x Щит 24г, 2x Телепорт')}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                  onChange={(e) => setFormData({...formData, itemToBuy: e.target.value})}
                  value={formData.itemToBuy}
                />
              </div>
            </>
          )}

          {/* 🔥 ІНФОРМАЦІЯ ПРО ТІКЕТ 🔥 */}
          <div className="bg-blue-900/20 border border-blue-800/30 p-3 rounded-lg flex items-start gap-2 mt-4">
            <Info className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
            <p className="text-blue-300 text-xs leading-relaxed">
              {t('orderModal.ticketInfo', 'Після оформлення буде створено тікет у Telegram. Як тільки адміністратор звільниться, він відповість вам та виконає замовлення.')}
            </p>
          </div>

          <button 
            type="submit"
            className={`w-full text-white font-bold py-4 rounded-xl transition-all mt-4 flex items-center justify-center gap-2 shadow-lg ${type === 'rss' ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-900/20' : 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/20'}`}
          >
            <CheckCircle2 className="w-5 h-5" /> 
            <span>
              {type === 'rss' && bankCount > 1
                ? `${t('orderModal.confirm', 'Додати в кошик')} (${bankCount} ${t('orderModal.pcs', 'шт.')} • ${formatAmount(totalRssPrice)})`
                : t('orderModal.confirm', 'Додати в кошик')}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default OrderModal;