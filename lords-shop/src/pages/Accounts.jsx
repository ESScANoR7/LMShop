import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  Lock,
  ImageIcon,
  Ticket,
  Heart,
  Scale,
  SlidersHorizontal,
  ArrowDownUp,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { PriceDisplay } from '../context/CurrencyContext';
import { useCompare } from '../context/CompareContext';
import { apiGet } from '../config/apiClient';
import { API_ENDPOINTS, getFullUrl, getImageUrl } from '../config/api';
import { useTranslation } from 'react-i18next';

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

const Accounts = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [accounts, setAccounts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const { appliedPromo } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { toggleCompare, isInCompare, compareList } = useCompare();

  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') || '');
  const [activeTab, setActiveTab] = useState('active');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  const ALL_TAG = 'ALL_TAG_CONSTANT';
  const [selectedTag, setSelectedTag] = useState(ALL_TAG);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearchTerm(q);
  }, [searchParams]);

  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const data = await apiGet(getFullUrl(API_ENDPOINTS.ACCOUNTS));
        if (Array.isArray(data)) {
          setAccounts([...data].reverse());
        }
      } catch (error) {
        console.error('Помилка завантаження бази даних:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchAccounts();
  }, []);

  const normalizeTag = (raw) => String(raw || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const formatTagLabel = (raw) => String(raw || '').trim().replace(/\s+/g, ' ');

  const allTags = (() => {
    const map = new Map();
    accounts
      .filter((acc) => acc.status === activeTab)
      .forEach((acc) => {
        (acc.tags || []).forEach((raw) => {
          const key = normalizeTag(raw);
          if (key && !map.has(key)) {
            map.set(key, formatTagLabel(raw));
          }
        });
      });
    return [
      { key: ALL_TAG, label: t('accounts.filter.all') },
      ...Array.from(map.entries()).map(([key, label]) => ({ key, label })),
    ];
  })();

  useEffect(() => {
    if (selectedTag !== ALL_TAG && !allTags.some((item) => item.key === selectedTag)) {
      setSelectedTag(ALL_TAG);
    }
  }, [activeTab, accounts]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredAccounts = accounts
    .filter((acc) => {
      if (acc.status !== activeTab) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase().trim();
        const possibleId = term.replace(/^(id\s*:?\s*|#)/, '');
        const matchesTitle = (acc.title || '').toLowerCase().includes(term);
        const matchesId = acc.id.toString() === possibleId || acc.id.toString() === term;
        if (!matchesTitle && !matchesId) return false;
      }
      if (selectedTag !== ALL_TAG && !(acc.tags || []).some((tag) => normalizeTag(tag) === selectedTag)) return false;
      const accPrice = parseFloat(acc.price);
      if (minPrice && accPrice < parseFloat(minPrice)) return false;
      if (maxPrice && accPrice > parseFloat(maxPrice)) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return parseFloat(a.price) - parseFloat(b.price);
      if (sortBy === 'price_desc') return parseFloat(b.price) - parseFloat(a.price);
      return 0;
    });

  const handleWishlistClick = (acc) => {
    toggleWishlist({
      id: acc.id,
      name: acc.title,
      desc: acc.shortDesc,
      price: acc.price,
      type: 'account',
      image: acc.images ? getImageUrl(acc.images[0]) : null,
    });
  };

  const hasActiveFilters = Boolean(minPrice || maxPrice || sortBy !== 'newest');

  return (
    <div className="relative pb-24 pt-4 sm:pt-6">
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[300px] z-0 opacity-75"
      />

      <div className="relative z-10">
        {/* Header & Active/Sold Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-7">
          <div>
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-1.5"
              style={{ color: 'var(--text-primary)' }}
            >
              {t('accounts.title')}
            </h1>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              {t('accounts.subtitle', 'Топові акаунти з перевіреною статистикою')}
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-xl border w-full md:w-auto"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('active')}
              className="flex-1 md:flex-none h-9 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors duration-150 cursor-pointer"
              style={
                activeTab === 'active'
                  ? { background: 'var(--accent)', color: '#ffffff' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('accounts.filter.active')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sold')}
              className="flex-1 md:flex-none h-9 px-4 rounded-lg inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors duration-150 cursor-pointer"
              style={
                activeTab === 'sold'
                  ? { background: 'var(--bg-card-hover)', color: 'var(--text-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Lock className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('accounts.filter.sold')}</span>
            </button>
          </div>
        </div>

        {/* Search & Filters Toggle */}
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              strokeWidth={1.75}
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              placeholder={t('accounts.searchPlaceholder', 'Пошук за назвою або ID (напр. ID 5)')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="lords-input w-full h-11 pl-10 pr-4 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className="h-11 px-4 rounded-[10px] inline-flex items-center justify-center gap-2 text-sm font-medium border transition-colors duration-150 cursor-pointer flex-shrink-0"
            style={
              isFilterOpen || hasActiveFilters
                ? { background: 'var(--accent-muted)', borderColor: 'var(--border-accent)', color: 'var(--text-primary)' }
                : { background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
            }
          >
            <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
            <span>{t('accounts.filters', 'Фільтри')}</span>
            {hasActiveFilters && <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--gold)' }} />}
          </button>
        </div>

        {/* Collapsible Filter Panel */}
        {isFilterOpen && (
          <div
            className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl mb-4 border"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                {t('accounts.minPrice', 'Мінімальна ціна ($)')}
              </label>
              <input
                type="number"
                placeholder="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="lords-input w-full h-10 px-3 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                {t('accounts.maxPrice', 'Максимальна ціна ($)')}
              </label>
              <input
                type="number"
                placeholder="9999"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="lords-input w-full h-10 px-3 text-sm font-mono"
              />
            </div>

            <div>
              <label
                className="flex items-center gap-1.5 text-xs font-medium mb-1.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ArrowDownUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{t('accounts.sorting', 'Сортування')}</span>
              </label>
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="lords-input w-full h-10 pl-3 pr-9 text-sm font-medium appearance-none cursor-pointer"
                >
                  <option value="newest">{t('accounts.sortNewest', 'Спочатку нові')}</option>
                  <option value="price_asc">{t('accounts.sortPriceAsc', 'Від дешевих до дорогих')}</option>
                  <option value="price_desc">{t('accounts.sortPriceDesc', 'Від дорогих до дешевих')}</option>
                </select>
                <ChevronDown
                  className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  style={{ color: 'var(--text-muted)' }}
                />
              </div>
            </div>

            {hasActiveFilters && (
              <div className="md:col-span-3 flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMinPrice('');
                    setMaxPrice('');
                    setSortBy('newest');
                  }}
                  className="text-xs font-medium transition-opacity hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--text-accent)' }}
                >
                  {t('accounts.resetFilters', 'Скинути фільтри')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tags strip */}
        {allTags.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-3 mb-7 custom-scrollbar">
            {allTags.map((tagObj) => {
              const active = selectedTag === tagObj.key;
              return (
                <button
                  key={tagObj.key}
                  type="button"
                  onClick={() => setSelectedTag(tagObj.key)}
                  className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer"
                  style={
                    active
                      ? { background: 'var(--accent)', borderColor: 'var(--border-accent)', color: '#ffffff' }
                      : { background: 'var(--bg-card)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                  }
                >
                  {tagObj.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Results */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border overflow-hidden"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
              >
                <div className="h-10 border-b" style={{ borderColor: 'var(--border-subtle)' }} />
                <div className="aspect-video" style={{ background: 'var(--bg-card-hover)' }} />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-3/4 rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                  <div className="h-4 w-full rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                </div>
              </div>
            ))}
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div
            className="text-center py-16 px-6 rounded-2xl border"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
          >
            <Search className="w-9 h-9 mx-auto mb-3" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            <p className="text-base font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
              {t('accounts.noAccounts', 'Нічого не знайдено')}
            </p>
            <button
              type="button"
              onClick={() => {
                setMinPrice('');
                setMaxPrice('');
                setSearchTerm('');
                setSelectedTag(ALL_TAG);
              }}
              className="mt-3 text-sm font-medium transition-opacity hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--gold)' }}
            >
              {t('accounts.resetFilters', 'Скинути фільтри')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAccounts.map((acc) => {
              const hasActiveDiscount = Boolean(isPromoApplicable(appliedPromo, 'account', acc.id) && acc.status === 'active' && appliedPromo);
              const isLiked = isInWishlist(acc.id, 'account');
              const inCompare = isInCompare(acc.id);
              const iPrice = parseFloat(acc.price || 0);
              const iBase = parseFloat(acc.base_price || iPrice);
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
                  key={acc.id}
                  className={`group rounded-2xl overflow-hidden flex flex-col border transition-colors duration-150 ${
                    acc.status === 'sold' ? 'opacity-80' : ''
                  }`}
                  style={{ background: 'var(--bg-card)', borderColor: cardBorder }}
                  onMouseEnter={(e) => {
                    if (!hasActiveDiscount) e.currentTarget.style.borderColor = 'var(--border-strong)';
                  }}
                  onMouseLeave={(e) => {
                    if (!hasActiveDiscount) e.currentTarget.style.borderColor = 'var(--border-default)';
                  }}
                >
                  {/* Top Bar above screenshot: ID + Promo + Compare/Wishlist (zero overlap over game stats) */}
                  <div
                    className="flex items-center justify-between gap-2 px-4 py-2.5 border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-medium" style={{ color: 'var(--gold)' }}>
                        #{acc.id}
                      </span>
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
                              ? 'Для Своїх'
                              : appliedPromo.type === 'percent'
                                ? `-${appliedPromo.value}%`
                                : appliedPromo.type === 'fixed'
                                  ? `-$${appliedPromo.value}`
                                  : 'Знижка'}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleCompare(acc);
                        }}
                        className="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer"
                        style={
                          inCompare
                            ? { background: 'var(--gold)', borderColor: 'var(--gold)', color: '#090d14' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                        }
                        title={inCompare ? 'Видалити з порівняння' : t('accounts.addToCompare', 'Додати до порівняння')}
                      >
                        <Scale className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleWishlistClick(acc)}
                        className="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors duration-150 cursor-pointer"
                        style={
                          isLiked
                            ? { background: 'var(--accent-muted)', borderColor: 'var(--border-accent)', color: 'var(--text-accent)' }
                            : { background: 'var(--bg-base)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                        }
                        title={isLiked ? t('accounts.removeFromWishlist') : t('accounts.addToWishlist')}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  {/* Screenshot */}
                  <Link
                    to={`/accounts/${acc.id}`}
                    className="relative aspect-video overflow-hidden flex items-center justify-center"
                    style={{ background: 'var(--bg-input)' }}
                  >
                    {acc.images && acc.images.length > 0 ? (
                      <img
                        src={getImageUrl(acc.images[0])}
                        alt={acc.title}
                        className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                          acc.status === 'sold' ? 'grayscale' : ''
                        }`}
                      />
                    ) : (
                      <ImageIcon className="w-10 h-10" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                    )}

                    {acc.status === 'sold' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/65 backdrop-blur-[1px]">
                        <span
                          className="px-4 py-1.5 rounded-lg border text-sm font-semibold tracking-wide"
                          style={{
                            background: 'rgba(9, 13, 20, 0.9)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {t('accounts.status.sold')}
                        </span>
                      </div>
                    )}
                  </Link>

                  {/* Body */}
                  <div className="p-5 flex flex-col flex-1">
                    <Link to={`/accounts/${acc.id}`}>
                      <h3 className="text-base font-semibold mb-1.5 line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                        {acc.title}
                      </h3>
                    </Link>

                    <p className="text-sm mb-4 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {acc.shortDesc || t('accounts.noDesc', 'Опис відсутній.')}
                    </p>

                    {acc.tags && acc.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-5 mt-auto">
                        {acc.tags
                          .filter((tag) => tag && tag.trim() !== '')
                          .slice(0, 4)
                          .map((tag) => (
                            <span
                              key={tag}
                              className="text-xs font-medium px-2 py-0.5 rounded-md border"
                              style={{
                                background: 'var(--bg-base)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {tag.trim()}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Price & Action */}
                    <div
                      className="flex items-center justify-between gap-3 pt-4 mt-auto border-t"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <PriceDisplay
                        price={hasActiveDiscount && discountedPrice < iPrice ? discountedPrice : iPrice}
                        originalPrice={hasActiveDiscount && discountedPrice < iPrice ? iPrice : null}
                        size="md"
                      />

                      {acc.status === 'active' ? (
                        <Link
                          to={`/accounts/${acc.id}`}
                          className="h-9 px-3.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap"
                          style={
                            hasActiveDiscount && appliedPromo.target === 'guild'
                              ? { background: 'var(--gold)', color: '#090d14' }
                              : { background: 'var(--accent)', color: '#ffffff' }
                          }
                          onMouseEnter={(e) => {
                            if (!(hasActiveDiscount && appliedPromo.target === 'guild')) {
                              e.currentTarget.style.background = 'var(--accent-hover)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!(hasActiveDiscount && appliedPromo.target === 'guild')) {
                              e.currentTarget.style.background = 'var(--accent)';
                            }
                          }}
                        >
                          <span>{t('accounts.details')}</span>
                          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="h-9 px-3.5 rounded-lg text-sm font-medium cursor-not-allowed border whitespace-nowrap"
                          style={{
                            background: 'var(--bg-base)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {t('accounts.unavailable')}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Compare Bar */}
      {compareList && compareList.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md sm:w-auto">
          <div
            className="px-4 py-2.5 rounded-xl border flex items-center justify-between gap-4"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'rgba(245, 158, 11, 0.38)',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="flex items-center gap-2.5 text-sm">
              <Scale className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
              <span style={{ color: 'var(--text-primary)' }}>
                {t('nav.compare', 'Порівняння')}:{' '}
                <strong className="font-mono" style={{ color: 'var(--gold)' }}>
                  {compareList.length}
                </strong>
              </span>
            </div>
            <Link
              to="/compare"
              className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-opacity hover:opacity-90"
              style={{ background: 'var(--gold)', color: '#090d14' }}
            >
              <span>{t('header.compare', 'Порівняти')}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default Accounts;
