import React, { useState, useEffect } from 'react';
import {
  ShoppingCart,
  Info,
  X,
  CheckCircle2,
  Ticket,
  Heart,
  Crown,
  Shield,
  Zap,
  Sparkles,
  Gift,
  Gem,
  Flame,
  Swords,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { PriceDisplay, useCurrency } from '../context/CurrencyContext';
import toast from 'react-hot-toast';
import { apiGet } from '../config/apiClient';
import { API_ENDPOINTS, getFullUrl, getImageUrl } from '../config/api';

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

const getIconAccentStyle = (colorCode) => {
  switch (colorCode) {
    case 'orange':
      return { background: 'rgba(245, 158, 11, 0.12)', borderColor: 'rgba(245, 158, 11, 0.28)', color: '#fbbf24' };
    case 'blue':
      return { background: 'rgba(59, 130, 246, 0.12)', borderColor: 'rgba(59, 130, 246, 0.28)', color: '#60a5fa' };
    case 'green':
      return { background: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.28)', color: '#34d399' };
    case 'purple':
      return { background: 'rgba(168, 85, 247, 0.12)', borderColor: 'rgba(168, 85, 247, 0.28)', color: '#c084fc' };
    case 'red':
      return { background: 'rgba(239, 68, 68, 0.12)', borderColor: 'rgba(239, 68, 68, 0.28)', color: '#f87171' };
    default:
      return { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-primary)' };
  }
};

const getOtherItemIcon = (item) => {
  const text = `${item.name || ''} ${item.tag || ''} ${item.desc || ''}`.toLowerCase();
  const cls = 'w-5 h-5';
  if (text.includes('буст') || text.includes('boost') || text.includes('швидк') || text.includes('speed')) {
    return <Zap className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('vip') || text.includes('віп') || text.includes('корон') || text.includes('crown')) {
    return <Crown className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('щит') || text.includes('shield') || text.includes('захист')) {
    return <Shield className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('пак') || text.includes('набір') || text.includes('pack') || text.includes('gift')) {
    return <Gift className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('кристал') || text.includes('сапфір') || text.includes('gem') || text.includes('алмаз')) {
    return <Gem className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('меч') || text.includes('sword') || text.includes('атака') || text.includes('war')) {
    return <Swords className={cls} strokeWidth={1.75} />;
  }
  if (text.includes('вогонь') || text.includes('fire') || text.includes('hot') || text.includes('топ')) {
    return <Flame className={cls} strokeWidth={1.75} />;
  }
  return <Sparkles className={cls} strokeWidth={1.75} />;
};

const OtherItems = () => {
  const { t } = useTranslation();

  const { addToCart, appliedPromo } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { formatAmount } = useCurrency();

  const [selectedItem, setSelectedItem] = useState(null);
  const [infoItem, setInfoItem] = useState(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [formData, setFormData] = useState({});

  const [specialItems, setSpecialItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchItems = async () => {
      try {
        const data = await apiGet(getFullUrl(API_ENDPOINTS.OTHER_ITEMS));
        if (Array.isArray(data)) setSpecialItems(data);
      } catch (error) {
        console.error('Помилка завантаження товарів:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchItems();
  }, []);

  const handleOpenModal = (item) => {
    setSelectedItem(item);
    const initialForm = {};
    (item.requiredFields || []).forEach((field) => {
      initialForm[field] = '';
    });
    setFormData(initialForm);
  };

  const handleInputChange = (fieldName, value) => {
    setFormData((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleSubmitOrder = (e) => {
    e.preventDefault();
    let extractedNickname = '';
    let extractedGuild = '';
    let extractedCoords = '';
    const otherDetails = [];
    Object.entries(formData).forEach(([key, value]) => {
      const lk = key.toLowerCase();
      if (lk.includes('нікнейм') || lk.includes('nickname') || lk.includes('нік')) extractedNickname = value;
      else if (lk.includes('гільдія') || lk.includes('guild') || lk.includes('тег')) extractedGuild = value;
      else if (lk.includes('координати') || lk.includes('k:')) extractedCoords = value;
      else otherDetails.push(`${key}: ${value}`);
    });
    addToCart({
      product: selectedItem,
      type: 'special',
      price: selectedItem.price,
      userData: {
        nickname: extractedNickname,
        guild: extractedGuild,
        coordinates: extractedCoords,
        details: otherDetails.join(' | '),
      },
    });
    setSelectedItem(null);
    toast.success(`${selectedItem.name} ${t('special_page.addedSuccess')}`);
  };

  const handleWishlistClick = (item) => {
    toggleWishlist({
      id: item.id,
      name: item.name,
      desc: item.desc,
      price: item.price,
      type: 'special',
      color: item.color,
    });
  };

  return (
    <div className="relative pb-20 pt-4 sm:pt-6">
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[300px] z-0 opacity-75"
      />

      <div className="relative z-10 flex flex-col gap-10">
        {/* Page Header */}
        <header className="max-w-2xl">
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-2.5"
            style={{ color: 'var(--text-primary)' }}
          >
            {t('special_page.title')}
          </h1>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t('special_page.subtitle')}
          </p>
        </header>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl p-5 border h-52"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div className="w-11 h-11 rounded-xl mb-4" style={{ background: 'var(--bg-card-hover)' }} />
                <div className="h-5 w-2/3 rounded-md mb-2" style={{ background: 'var(--bg-card-hover)' }} />
                <div className="h-4 w-full rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
              </div>
            ))}
          </div>
        ) : specialItems.length === 0 ? (
          <div
            className="text-center py-12 px-6 rounded-2xl border text-sm"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
          >
            {t('special_page.noItems')}
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {specialItems.map((item) => {
              const hasActiveDiscount = Boolean(isPromoApplicable(appliedPromo, 'special', item.id) && appliedPromo);
              const isLiked = isInWishlist(item.id, 'special');
              const iPrice = parseFloat(item.price || 0);
              const iBase = parseFloat(item.base_price || iPrice);
              let discountedPrice = iPrice;

              if (hasActiveDiscount) {
                if (appliedPromo.target === 'guild') discountedPrice = iBase;
                else if (appliedPromo.type === 'percent') discountedPrice = iPrice - (iPrice * parseFloat(appliedPromo.value)) / 100;
                else if (appliedPromo.type === 'fixed' && appliedPromo.target_items?.length > 0) {
                  discountedPrice = Math.max(0, iPrice - parseFloat(appliedPromo.value));
                }
              }

              const cardBorder = hasActiveDiscount
                ? appliedPromo.target === 'guild'
                  ? 'rgba(245, 158, 11, 0.42)'
                  : 'var(--border-accent)'
                : 'var(--border-default)';

              return (
                <article
                  key={item.id}
                  className="group rounded-2xl p-5 flex flex-col justify-between border transition-colors duration-150"
                  style={{ background: 'var(--bg-card)', borderColor: cardBorder }}
                  onMouseEnter={(e) => {
                    if (!hasActiveDiscount) e.currentTarget.style.borderColor = 'var(--border-strong)';
                  }}
                  onMouseLeave={(e) => {
                    if (!hasActiveDiscount) e.currentTarget.style.borderColor = 'var(--border-default)';
                  }}
                >
                  <div className="flex flex-col flex-1">
                    {/* Top row: Icon + Tag/Discount + Wishlist (zero overlaps) */}
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                        <div
                          className="w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0"
                          style={getIconAccentStyle(item.color)}
                        >
                          {getOtherItemIcon(item)}
                        </div>

                        {item.tag && (
                          <span
                            className="px-2 py-0.5 rounded-md text-xs font-medium border"
                            style={{
                              background: 'var(--accent-muted)',
                              borderColor: 'var(--border-accent)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {item.tag}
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
                        onClick={() => handleWishlistClick(item)}
                        className="w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 transition-colors duration-150 cursor-pointer"
                        style={
                          isLiked
                            ? { background: 'var(--accent-muted)', borderColor: 'var(--border-accent)', color: 'var(--text-accent)' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-muted)' }
                        }
                        title={isLiked ? t('special_page.removeFromWishlist') : t('special_page.addToWishlist')}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.75} />
                      </button>
                    </div>

                    {/* Title, Description & Photo Preview Trigger */}
                    <h3 className="text-base font-semibold mb-1.5 leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {item.name}
                    </h3>
                    <p className="text-sm leading-relaxed mb-4" style={{ color: 'var(--text-secondary)' }}>
                      {item.desc}
                    </p>

                    {Array.isArray(item.images) && item.images.length > 0 && (
                      <div className="mb-4 mt-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setInfoItem(item);
                            setActivePhotoIdx(0);
                          }}
                          className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border transition-colors duration-150 cursor-pointer"
                          style={{
                            background: 'var(--bg-base)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                          onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                        >
                          <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                          <span>{t('special_page.moreInfoPhoto', 'Детальніше / Фото')}</span>
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            ({item.images.length})
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Footer: Price & Buy */}
                  <div
                    className="pt-4 border-t flex items-center justify-between gap-3 mt-auto"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <PriceDisplay
                      price={discountedPrice}
                      originalPrice={hasActiveDiscount && discountedPrice < iPrice ? iPrice : null}
                      size="md"
                    />

                    <button
                      type="button"
                      onClick={() => handleOpenModal(item)}
                      className="h-10 px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer whitespace-nowrap"
                      style={{
                        background: 'var(--accent)',
                        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
                    >
                      <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
                      <span>{t('special_page.buy')}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>

      {/* Info & Photo Gallery Modal */}
      {infoItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ background: 'var(--bg-overlay)' }}
            onClick={() => setInfoItem(null)}
          />
          <div
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl p-6 border custom-scrollbar"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
            }}
          >
            <button
              type="button"
              onClick={() => setInfoItem(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <div className="pr-10 mb-5">
              {infoItem.tag && (
                <span
                  className="inline-block text-xs font-medium px-2 py-0.5 rounded-md border mb-2"
                  style={{
                    background: 'var(--accent-muted)',
                    borderColor: 'var(--border-accent)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {infoItem.tag}
                </span>
              )}
              <h2 className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
                {infoItem.name}
              </h2>
              <p className="text-sm mt-1.5 leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                {infoItem.desc}
              </p>
            </div>

            {Array.isArray(infoItem.images) && infoItem.images.length > 0 && (
              <div className="mb-5">
                <div
                  className="relative rounded-xl overflow-hidden border flex items-center justify-center"
                  style={{ background: 'var(--bg-input)', borderColor: 'var(--border-default)' }}
                >
                  <img
                    src={getImageUrl(infoItem.images[activePhotoIdx] || infoItem.images[0])}
                    alt={infoItem.name}
                    className="w-full max-h-[55vh] object-contain"
                  />
                  {infoItem.images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIdx((prev) => (prev - 1 + infoItem.images.length) % infoItem.images.length)
                        }
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx((prev) => (prev + 1) % infoItem.images.length)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                </div>

                {infoItem.images.length > 1 && (
                  <div className="flex gap-2 mt-3 overflow-x-auto pb-1 custom-scrollbar">
                    {infoItem.images.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setActivePhotoIdx(i)}
                        className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-opacity cursor-pointer ${
                          i === activePhotoIdx ? 'border-amber-400 opacity-100' : 'border-transparent opacity-55 hover:opacity-100'
                        }`}
                      >
                        <img src={getImageUrl(img)} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div
              className="flex items-center justify-between gap-3 pt-4 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <PriceDisplay price={parseFloat(infoItem.price || 0)} size="lg" />
              <button
                type="button"
                onClick={() => {
                  const target = infoItem;
                  setInfoItem(null);
                  handleOpenModal(target);
                }}
                className="h-10 px-5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer"
                style={{ background: 'var(--accent)' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
              >
                <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
                <span>{t('special_page.buy')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ background: 'var(--bg-overlay)' }}
            onClick={() => setSelectedItem(null)}
          />

          <div
            translate="no"
            className="relative w-full max-w-md rounded-2xl p-6 border notranslate"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-default)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer"
              style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <h2 className="text-lg font-semibold mb-1 pr-10" style={{ color: 'var(--text-primary)' }}>
              {t('special_page.modalTitle')}
            </h2>
            <p className="text-sm font-medium mb-5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--text-secondary)' }}>
              <span>{selectedItem.name}</span>
              <span className="font-mono font-semibold" style={{ color: 'var(--gold)' }}>
                {formatAmount(parseFloat(selectedItem.price || 0))}
              </span>
            </p>

            <form onSubmit={handleSubmitOrder} className="space-y-4">
              {selectedItem.requiredFields?.map((field, index) => (
                <div key={index}>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    {field}
                  </label>
                  <input
                    required
                    value={formData[field] || ''}
                    onChange={(e) => handleInputChange(field, e.target.value)}
                    placeholder={`${t('special_page.enterPrefix')} ${field.toLowerCase()}`}
                    className="lords-input w-full h-11 px-3.5 text-sm"
                  />
                </div>
              ))}

              <div
                className="p-3.5 rounded-xl flex gap-2.5 border"
                style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}
              >
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {t('special_page.modalInfo')}
                </p>
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                style={{
                  background: 'var(--accent)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
              >
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                <span>{t('special_page.addToCartBtn')}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OtherItems;
