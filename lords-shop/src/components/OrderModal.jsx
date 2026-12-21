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

  const maxBanks =
    type === 'rss'
      ? Math.max(1, Math.min(parseInt(product?.max_quantity, 10) || 10, 50))
      : 1;

  const bulkMinQty = type === 'rss' ? Math.max(0, parseInt(product?.bulk_min_qty, 10) || 0) : 0;
  const bulkPrice = type === 'rss' ? parseFloat(product?.bulk_price) || 0 : 0;
  const hasBulkTier = bulkMinQty > 0 && bulkPrice > 0;

  const [bankCount, setBankCount] = useState(1);
  const [bankEntries, setBankEntries] = useState(['']);

  const [formData, setFormData] = useState({
    rssData: '',
    nickname: '',
    guild: '',
    might: '',
    amount: 100000,
    itemToBuy: '',
  });

  useEffect(() => {
    if (isOpen && product) {
      setBankCount(1);
      setBankEntries([product.prefilledData || '']);
      setFormData((prev) => ({
        ...prev,
        rssData: product.prefilledData || '',
      }));
    }
  }, [isOpen, product]);

  if (!isOpen || !product) return null;

  const handleBankCountChange = (nextCount) => {
    const clamped = Math.max(1, Math.min(maxBanks, nextCount));
    setBankCount(clamped);
    setBankEntries((prev) => {
      if (clamped > prev.length) {
        return [...prev, ...Array(clamped - prev.length).fill('')];
      }
      return prev.slice(0, clamped);
    });
  };

  const handleBankEntryChange = (idx, value) => {
    setBankEntries((prev) => prev.map((entry, i) => (i === idx ? value : entry)));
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
          rssData:
            bankCount > 1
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

    const cartItem = {
      product: product,
      type: type,
      userData: formData,
      price: product.price || product.rate || product.base_price || 0,
    };

    addToCart(cartItem);
    toast.success(t('special_page.addedSuccess', 'Додано до кошика!'));
    setFormData({ rssData: '', nickname: '', guild: '', might: '', amount: 100000, itemToBuy: '' });
    onClose();
  };

  const rawTitle = t('orderModal.title', { name: productName, defaultValue: `Оформлення: ${productName}` });
  const modalTitle = rawTitle.includes('{{name}}') ? rawTitle.replace('{{name}}', productName) : rawTitle;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{ background: 'var(--bg-overlay)' }}
        onClick={onClose}
      />

      <div
        translate="no"
        className="relative w-full max-w-md rounded-2xl p-6 overflow-y-auto max-h-[90vh] border custom-scrollbar notranslate"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border-default)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer"
          style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <h2
          className="text-lg font-semibold mb-5 pr-10 pb-3.5 border-b"
          style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
        >
          {modalTitle}
        </h2>

        <form translate="no" onSubmit={handleSubmit} className="space-y-4 notranslate">
          {type === 'rss' ? (
            <>
              <div
                className="p-3.5 rounded-xl flex items-start gap-2.5 border"
                style={{
                  background: 'var(--gold-muted)',
                  borderColor: 'rgba(245, 158, 11, 0.28)',
                }}
              >
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                <p className="text-xs font-medium leading-relaxed" style={{ color: 'var(--gold)' }}>
                  {t(
                    'orderModal.rssWarningFull',
                    'Гравець має бути подалі від Fort та знаходитись у відкритій гільдії (більше 20 місць без ліміту по міці) у себе в королівстві!'
                  ).replace(/^⚠️\s*/, '')}
                </p>
              </div>

              {maxBanks > 1 && (
                <div
                  className="rounded-xl p-3.5 border space-y-3"
                  style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {t('orderModal.banksQuantity', 'Кількість банків')}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {t('orderModal.maxBanksHint', { max: maxBanks, defaultValue: `Максимум за 1 раз: ${maxBanks} шт.` })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleBankCountChange(bankCount - 1)}
                        disabled={bankCount <= 1}
                        className="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        style={{
                          background: 'var(--bg-card)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                      <span className="w-7 text-center font-mono text-base font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                        {bankCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBankCountChange(bankCount + 1)}
                        disabled={bankCount >= maxBanks}
                        className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        style={{ background: 'var(--gold)', color: '#090d14' }}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  </div>

                  {hasBulkTier &&
                    (isBulkActive ? (
                      <div
                        className="px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between gap-2"
                        style={{
                          background: 'rgba(16, 185, 129, 0.1)',
                          borderColor: 'rgba(16, 185, 129, 0.28)',
                          color: '#34d399',
                        }}
                      >
                        <span>
                          {t('orderModal.bulkActive', {
                            price: formatAmount(bulkPrice),
                            defaultValue: `Опт активний: ${formatAmount(bulkPrice)} / шт.`,
                          }).replace(/^🎉\s*/, '')}
                        </span>
                        {bulkSavings > 0 && (
                          <span className="font-mono font-semibold whitespace-nowrap">-{formatAmount(bulkSavings)}</span>
                        )}
                      </div>
                    ) : (
                      <div
                        className="px-3 py-2 rounded-lg border text-xs font-medium"
                        style={{
                          background: 'var(--gold-muted)',
                          borderColor: 'rgba(245, 158, 11, 0.25)',
                          color: 'var(--gold)',
                        }}
                      >
                        {t('orderModal.bulkHint', {
                          min: bulkMinQty,
                          price: formatAmount(bulkPrice),
                          more: bulkMinQty - bankCount,
                          defaultValue: `Від ${bulkMinQty} шт. — ціна ${formatAmount(bulkPrice)} / шт. (додайте ще ${bulkMinQty - bankCount} шт.)`,
                        }).replace(/^🔥\s*/, '')}
                      </div>
                    ))}
                </div>
              )}

              <div className="space-y-3">
                {bankEntries.slice(0, bankCount).map((entryValue, idx) => (
                  <div key={idx}>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      {bankCount > 1
                        ? `${t('orderModal.bankNum', { num: idx + 1, defaultValue: `Банк #${idx + 1}` })} — ${t('orderModal.rssDataLabel', 'Ваші дані (Гільдія, Нікнейм, Координати)')}`
                        : t('orderModal.rssDataLabel', 'Ваші дані (Гільдія, Нікнейм, Координати)')}
                    </label>
                    <input
                      required
                      placeholder={t('orderModal.rssPlaceholder', '[xxx]name123 K:1111 X:111 Y:111')}
                      className="lords-input w-full h-11 px-3.5 font-mono text-sm"
                      onChange={(e) => handleBankEntryChange(idx, e.target.value)}
                      value={entryValue}
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  {t('orderModal.nickname', 'Нікнейм (нік)')}
                </label>
                <input
                  required
                  className="lords-input w-full h-11 px-3.5 text-sm"
                  onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
                  value={formData.nickname}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  {t('orderModal.guild', 'Гільдія')}
                </label>
                <input
                  required
                  className="lords-input w-full h-11 px-3.5 text-sm"
                  onChange={(e) => setFormData({ ...formData, guild: e.target.value })}
                  value={formData.guild}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  {t('order.might', 'Міць акаунта')}
                </label>
                <input
                  required
                  type="number"
                  className="lords-input w-full h-11 px-3.5 font-mono text-sm"
                  onChange={(e) => setFormData({ ...formData, might: e.target.value })}
                  value={formData.might}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  {t('order.gemsAmount', 'Кількість самоцвітів')}
                </label>
                <input
                  required
                  type="number"
                  step="100000"
                  min="100000"
                  className="lords-input w-full h-11 px-3.5 font-mono text-sm"
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  value={formData.amount}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  {t('order.gemsItem', 'Що саме купити (Товари)')}
                </label>
                <input
                  required
                  placeholder={t('orderModal.gemsItemPlaceholder', 'Наприклад: 3x Щит 24г, 2x Телепорт')}
                  className="lords-input w-full h-11 px-3.5 text-sm"
                  onChange={(e) => setFormData({ ...formData, itemToBuy: e.target.value })}
                  value={formData.itemToBuy}
                />
              </div>
            </>
          )}

          <div
            className="p-3 rounded-xl flex items-start gap-2.5 border"
            style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
          >
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t(
                'orderModal.ticketInfo',
                'Після оформлення буде створено тікет у Telegram. Як тільки адміністратор звільниться, він відповість вам та виконає замовлення.'
              )}
            </p>
          </div>

          <button
            type="submit"
            className="w-full h-11 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
            style={
              type === 'rss'
                ? { background: 'var(--gold)', color: '#090d14' }
                : { background: 'var(--accent)', color: '#ffffff' }
            }
          >
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            <span className="font-mono tabular-nums">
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
