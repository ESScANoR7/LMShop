import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingCart, Gem, PackageOpen, Info, Ticket, Heart, Tag, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import OrderModal from '../components/OrderModal';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { PriceDisplay, useCurrency } from '../context/CurrencyContext';
import { apiGet } from '../config/apiClient';
import { API_ENDPOINTS, getFullUrl } from '../config/api';

const isPromoApplicable = (promo, type, id) => {
  if (!promo) return false;
  const prefix = type === 'account' ? 'acc_' : type === 'rss' ? 'rss_' : type === 'gems' ? 'gem_' : 'oth_';
  if (promo.target_items && promo.target_items.length > 0) {
    return promo.target_items.includes(`${prefix}${id}`) || promo.target_items.includes(`${prefix}all`);
  }
  if (promo.target === 'all' || promo.target === 'guild') return true;
  if (promo.target === 'accounts' && type === 'account') return true;
  if (promo.target === 'other' && type !== 'account') return true;
  return false;
};

const Resources = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const { appliedPromo } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { formatAmount } = useCurrency();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [orderType, setOrderType] = useState('rss');

  const [rssList, setRssList] = useState([]);
  const [gemsList, setGemsList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchResourcesAndGems = async () => {
      try {
        const [rssData, gemsData] = await Promise.all([
          apiGet(getFullUrl(API_ENDPOINTS.RESOURCES)),
          apiGet(getFullUrl(API_ENDPOINTS.GEMS)),
        ]);
        if (Array.isArray(rssData)) setRssList(rssData);
        if (Array.isArray(gemsData)) setGemsList(gemsData);
      } catch (error) {
        console.error('Помилка завантаження даних:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchResourcesAndGems();
  }, []);

  const openOrder = (product, type) => {
    if (type === 'gems') {
      navigate('/gems-builder', { state: { baseRate: product.rate } });
    } else {
      setSelectedProduct({ ...product, price: product.price });
      setOrderType(type);
      setIsModalOpen(true);
    }
  };

  const handleWishlistClick = (item, type) => {
    toggleWishlist({
      id: item.id,
      name: type === 'gems' ? `${t('nav.gems')}: ${item.range}` : item.name,
      desc: type === 'gems' ? `${t('resources_page.mightLabel')} ${item.range}` : item.desc,
      price: type === 'gems' ? item.rate : item.price,
      type,
    });
  };

  const renderCard = (item, type) => {
    const isGem = type === 'gems';
    const hasActiveDiscount = Boolean(isPromoApplicable(appliedPromo, type, item.id) && appliedPromo);
    const isLiked = isInWishlist(item.id, type);

    const iPrice = parseFloat(isGem ? item.rate : item.price || 0);
    const iBase = parseFloat(item.base_price || iPrice);
    let discountedPrice = iPrice;

    if (hasActiveDiscount) {
      if (appliedPromo.target === 'guild') {
        discountedPrice = iBase;
      } else if (appliedPromo.type === 'percent') {
        discountedPrice = iPrice - (iPrice * parseFloat(appliedPromo.value)) / 100;
      } else if (appliedPromo.type === 'fixed' && appliedPromo.target_items?.length > 0) {
        discountedPrice = Math.max(0, iPrice - parseFloat(appliedPromo.value));
      }
    }

    const promoBorder = hasActiveDiscount
      ? appliedPromo.target === 'guild'
        ? 'rgba(245, 158, 11, 0.42)'
        : 'var(--border-accent)'
      : 'var(--border-default)';

    const bulkMin = parseInt(item.bulk_min_qty || 0, 10);
    const bulkPrice = parseFloat(item.bulk_price || 0);
    const hasBulk = !isGem && bulkMin > 0 && bulkPrice > 0;
    const isAutoRss = !isGem && Boolean(item.auto_delivery_enabled);
    const isAutoSoldOut = isAutoRss && Boolean(item.is_auto_sold_out || Number(item.auto_stock || 0) <= 0);

    return (
      <article
        key={item.id}
        className={`group relative overflow-hidden rounded-2xl p-5 flex flex-col justify-between border transition-colors duration-150 ${isAutoSoldOut ? 'opacity-70' : ''}`}
        style={{
          background: 'var(--bg-card)',
          borderColor: promoBorder,
        }}
        onMouseEnter={(e) => {
          if (!hasActiveDiscount && !isAutoSoldOut) e.currentTarget.style.borderColor = 'var(--border-strong)';
        }}
        onMouseLeave={(e) => {
          if (!hasActiveDiscount) e.currentTarget.style.borderColor = 'var(--border-default)';
        }}
      >
        {/* Top row: Icon + Promo badge + Wishlist */}
        <div>
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              {isGem ? (
                <div
                  className="w-10 h-10 rounded-[10px] flex items-center justify-center border flex-shrink-0"
                  style={{
                    background: 'rgba(56, 189, 248, 0.1)',
                    borderColor: 'rgba(56, 189, 248, 0.26)',
                    color: '#38bdf8',
                  }}
                >
                  <Gem className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </div>
              ) : (
                <div
                  className="w-10 h-10 rounded-[10px] flex items-center justify-center border flex-shrink-0"
                  style={{
                    background: 'var(--gold-muted)',
                    borderColor: 'rgba(245, 158, 11, 0.26)',
                    color: 'var(--gold)',
                  }}
                >
                  <PackageOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </div>
              )}

              {isAutoRss && !isAutoSoldOut && (
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap"
                  style={{
                    background: 'rgba(16, 185, 129, 0.1)',
                    borderColor: 'rgba(16, 185, 129, 0.28)',
                    color: '#34d399',
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" />
                  <span>{t('resources_page.autoDeliveryBadge', 'Автодоставка 24/7')}</span>
                </span>
              )}

              {isAutoSoldOut && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap"
                  style={{
                    background: 'var(--bg-base)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Lock className="w-3 h-3" strokeWidth={1.75} />
                  <span>{t('resources_page.autoSoldOut', 'Тимчасово недоступно')}</span>
                </span>
              )}

              {hasActiveDiscount && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] font-medium border whitespace-nowrap"
                  style={
                    appliedPromo.target === 'guild'
                      ? { background: 'var(--gold-muted)', borderColor: 'rgba(245, 158, 11, 0.35)', color: 'var(--gold)' }
                      : { background: 'var(--accent-muted)', borderColor: 'var(--border-accent)', color: 'var(--text-accent)' }
                  }
                >
                  <Ticket className="w-3 h-3" strokeWidth={1.75} />
                  <span>
                    {appliedPromo.target === 'guild'
                      ? 'Свої'
                      : appliedPromo.type === 'percent'
                        ? `-${appliedPromo.value}%`
                        : appliedPromo.type === 'fixed'
                          ? `-$${appliedPromo.value}`
                          : 'Знижка'}
                  </span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleWishlistClick(item, type)}
              className="w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 transition-colors duration-150 cursor-pointer"
              style={
                isLiked
                  ? { color: 'var(--text-accent)', background: 'var(--accent-muted)', borderColor: 'var(--border-accent)' }
                  : { color: 'var(--text-muted)', background: 'var(--bg-base)', borderColor: 'var(--border-default)' }
              }
              title={isLiked ? t('resources_page.removeFromWishlist') : t('resources_page.addToWishlist')}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.75} />
            </button>
          </div>

          {/* Title & Description */}
          <div className="mb-4">
            {isGem ? (
              <div>
                <div className="text-xs font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  {t('resources_page.mightLabel')}
                </div>
                <h3 className="text-lg font-semibold font-mono tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {item.range}
                </h3>
              </div>
            ) : (
              <>
                <h3 className="text-base font-semibold leading-snug mb-1" style={{ color: 'var(--text-primary)' }}>
                  {item.name}
                </h3>
                {item.desc && (
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </p>
                )}
              </>
            )}
          </div>

          {/* Bulk tier pill */}
          {hasBulk && (
            <div className="mb-3">
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border"
                style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  borderColor: 'rgba(16, 185, 129, 0.28)',
                  color: '#34d399',
                }}
              >
                <Tag className="w-3 h-3 flex-shrink-0" strokeWidth={1.75} />
                <span className="font-mono tabular-nums">
                  {t('resources_page.bulkBadge', {
                    min: bulkMin,
                    price: formatAmount(bulkPrice),
                    defaultValue: `Від ${bulkMin} шт.: ${formatAmount(bulkPrice)} / шт.`,
                  }).replace(/^🔥\s*/, '')}
                </span>
              </div>
            </div>
          )}

          {/* Subtle 24/7 balance-coins hint for active auto-delivery packs */}
          {isAutoRss && !isAutoSoldOut && (
            <p className="text-xs leading-relaxed mb-4" style={{ color: 'var(--text-muted)' }}>
              {t(
                'resources_page.autoDeliveryBalanceHint',
                'Для миттєвої доставки 24/7 оплатіть монетами з балансу'
              )}
            </p>
          )}
        </div>

        {/* Footer: Price & Order CTA */}
        <div
          className="flex items-center justify-between gap-3 mt-auto pt-4 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <PriceDisplay
            price={hasActiveDiscount && discountedPrice < iPrice ? discountedPrice : iPrice}
            originalPrice={hasActiveDiscount && discountedPrice < iPrice ? iPrice : null}
            size="md"
          />

          <button
            type="button"
            disabled={isAutoSoldOut}
            onClick={() => !isAutoSoldOut && openOrder(item, type)}
            className={`h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 border transition-colors duration-150 ${
              isAutoSoldOut ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
            }`}
            style={
              isAutoSoldOut
                ? { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
                : hasActiveDiscount
                  ? appliedPromo.target === 'guild'
                    ? { background: 'var(--gold)', borderColor: 'var(--gold)', color: '#090d14' }
                    : { background: 'var(--accent)', borderColor: 'var(--border-accent)', color: '#ffffff' }
                  : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' }
            }
            onMouseEnter={(e) => {
              if (!hasActiveDiscount && !isAutoSoldOut) {
                e.currentTarget.style.background = 'var(--accent)';
                e.currentTarget.style.borderColor = 'var(--border-accent)';
                e.currentTarget.style.color = '#ffffff';
              }
            }}
            onMouseLeave={(e) => {
              if (!hasActiveDiscount && !isAutoSoldOut) {
                e.currentTarget.style.background = 'var(--bg-base)';
                e.currentTarget.style.borderColor = 'var(--border-default)';
                e.currentTarget.style.color = 'var(--text-primary)';
              }
            }}
            aria-label={isAutoSoldOut ? t('resources_page.autoSoldOut', 'Тимчасово недоступно') : t('special_page.buy', 'Купити')}
            title={isAutoSoldOut ? t('resources_page.autoSoldOut', 'Тимчасово недоступно') : undefined}
          >
            {isAutoSoldOut ? (
              <Lock className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="relative pb-20 pt-4 sm:pt-6">
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[300px] z-0 opacity-75"
      />

      <div className="relative z-10 flex flex-col gap-12">
        {/* Page Header */}
        <header className="max-w-2xl">
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-2.5"
            style={{ color: 'var(--text-primary)' }}
          >
            {t('resources_page.title')}
          </h1>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t('resources_page.subtitle')}
          </p>
        </header>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl p-5 border h-52"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div className="w-10 h-10 rounded-[10px] mb-4" style={{ background: 'var(--bg-card-hover)' }} />
                <div className="h-5 w-2/3 rounded-md mb-2" style={{ background: 'var(--bg-card-hover)' }} />
                <div className="h-4 w-full rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* RESOURCES (RSS) */}
            <section>
              <div
                className="flex items-center justify-between gap-3 mb-6 pb-3.5 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <PackageOpen className="w-5 h-5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.015em]" style={{ color: 'var(--text-primary)' }}>
                    {t('resources_page.rssTitle')}
                  </h2>
                </div>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {rssList.length}
                </span>
              </div>

              {rssList.length === 0 ? (
                <div
                  className="py-10 px-6 rounded-2xl border text-center text-sm"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                >
                  {t('resources_page.noRss')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {rssList.map((pack) => renderCard(pack, 'rss'))}
                </div>
              )}
            </section>

            {/* GEMS */}
            <section>
              <div
                className="flex items-center justify-between gap-3 mb-6 pb-3.5 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <Gem className="w-5 h-5" strokeWidth={1.75} style={{ color: '#38bdf8' }} />
                  <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.015em]" style={{ color: 'var(--text-primary)' }}>
                    {t('resources_page.gemsTitle')}
                  </h2>
                </div>

                <div className="group relative flex items-center gap-1.5 cursor-help">
                  <span className="text-xs font-medium hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                    {t('resources_page.tooltipTitle')}
                  </span>
                  <Info className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                  <div
                    className="absolute right-0 bottom-8 w-64 p-3.5 rounded-xl text-xs opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none z-20 leading-relaxed border"
                    style={{
                      background: 'var(--bg-elevated)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                      boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
                    }}
                  >
                    {t('resources_page.tooltipDesc')}
                  </div>
                </div>
              </div>

              {gemsList.length === 0 ? (
                <div
                  className="py-10 px-6 rounded-2xl border text-center text-sm"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
                >
                  {t('resources_page.noGems')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {gemsList.map((gem) => renderCard(gem, 'gems'))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <OrderModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        product={selectedProduct}
        type={orderType}
      />
    </div>
  );
};

export default Resources;
