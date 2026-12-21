import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Zap, ShieldCheck, Clock, Crown, PackageOpen, ArrowRight, ArrowUpRight, Flame } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiGet } from '../config/apiClient';
import { PriceDisplay } from '../context/CurrencyContext';
import { API_ENDPOINTS, getFullUrl, getImageUrl } from '../config/api';

const Home = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [spotlightAccount, setSpotlightAccount] = useState(null);
  const [gridAccounts, setGridAccounts] = useState([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);

  // Easter egg — 7 clicks on "Lord"
  const [eggClicks, setEggClicks] = useState(0);
  const handleLordClick = () => {
    const next = eggClicks + 1;
    setEggClicks(next);
    if (next >= 7) {
      setEggClicks(0);
      navigate('/easter-egg');
    }
    clearTimeout(window._lordEggTimer);
    window._lordEggTimer = setTimeout(() => setEggClicks(0), 1500);
  };

  useEffect(() => {
    const loadAccounts = async () => {
      try {
        const [data, storeCfg] = await Promise.all([
          apiGet(getFullUrl(API_ENDPOINTS.ACCOUNTS)),
          apiGet(getFullUrl(API_ENDPOINTS.STORE_STATUS)).catch(() => null),
        ]);
        if (Array.isArray(data)) {
          const active = data.filter((acc) => acc.status === 'active');
          const sorted = [...active].sort((a, b) => Number(b.id) - Number(a.id));
          const byId = new Map(sorted.map((acc) => [Number(acc.id), acc]));

          const heroId = storeCfg?.home_hero_account_id ? Number(storeCfg.home_hero_account_id) : null;
          const chosenHero = (heroId && byId.get(heroId)) || sorted[0] || null;

          const featuredIds = Array.isArray(storeCfg?.home_featured_account_ids)
            ? storeCfg.home_featured_account_ids.map((id) => Number(id))
            : [];

          const pickedGrid = [];
          const usedIds = new Set(chosenHero ? [Number(chosenHero.id)] : []);

          for (const fid of featuredIds) {
            const acc = byId.get(fid);
            if (acc && !usedIds.has(fid)) {
              pickedGrid.push(acc);
              usedIds.add(fid);
            }
            if (pickedGrid.length >= 3) break;
          }

          if (pickedGrid.length < 3) {
            for (const acc of sorted) {
              const aid = Number(acc.id);
              if (!usedIds.has(aid)) {
                pickedGrid.push(acc);
                usedIds.add(aid);
              }
              if (pickedGrid.length >= 3) break;
            }
          }

          setSpotlightAccount(chosenHero);
          setGridAccounts(pickedGrid.length > 0 ? pickedGrid : sorted.slice(0, 3));
        }
      } catch (err) {
        console.error('Помилка завантаження акаунтів на головній:', err);
      } finally {
        setIsLoadingAccounts(false);
      }
    };
    loadAccounts();
  }, []);

  const spotlightImg =
    spotlightAccount?.images && spotlightAccount.images.length > 0
      ? getImageUrl(spotlightAccount.images[0])
      : null;

  const trustItems = [
    {
      icon: Zap,
      title: t('home.trust.title1'),
      desc: t('home.trust.desc1'),
    },
    {
      icon: ShieldCheck,
      title: t('home.trust.title2'),
      desc: t('home.trust.desc2'),
    },
    {
      icon: Clock,
      title: t('home.trust.title3'),
      desc: t('home.trust.desc3'),
    },
  ];

  return (
    <div className="relative pb-16">
      {/* Restrained warm flame ambient wash anchored to top of Home (scrolls naturally) */}
      <div
        aria-hidden="true"
        className="hero-flame-wash pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-screen h-[440px] z-0"
      />

      <div className="relative z-10 flex flex-col gap-14 sm:gap-16">
        {/* ========================================== */}
        {/* 1. ASYMMETRIC HERO + LIVE SPOTLIGHT        */}
        {/* ========================================== */}
        <section className="pt-3 sm:pt-6 lg:pt-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start lg:items-center">
            {/* Left: Brand Headline & Primary Actions */}
            <div className="lg:col-span-6 flex flex-col items-start">
              <div
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium mb-5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Flame className="w-3.5 h-3.5" strokeWidth={1.85} style={{ color: 'var(--gold)' }} />
                <span>{t('home.hero.eyebrow', 'Lords Mobile • Telegram-підтримка 24/7')}</span>
              </div>

              <h1
                className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-[-0.03em] leading-[1.06] mb-5"
                style={{ color: 'var(--text-primary)' }}
              >
                <span
                  onClick={handleLordClick}
                  className="cursor-pointer select-none transition-opacity duration-150 hover:opacity-85"
                  style={{ color: 'var(--gold)' }}
                  title={eggClicks > 0 ? `${eggClicks}/7` : undefined}
                >
                  Lord
                </span>
                <span>Treasury</span>
              </h1>

              <p
                className="text-base sm:text-lg leading-relaxed max-w-xl mb-8"
                style={{ color: 'var(--text-secondary)' }}
              >
                {t(
                  'home.hero.subtitle',
                  'Ресурси, сапфіри та перевірені акаунти за чесними цінами. Швидка видача та пряма підтримка в Telegram.'
                )}
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                <Link
                  to="/accounts"
                  className="h-12 px-6 rounded-xl text-[15px] font-semibold text-white inline-flex items-center justify-center gap-2 border transition-colors duration-150"
                  style={{
                    background: 'var(--accent)',
                    borderColor: 'var(--border-accent)',
                    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 12px 28px -12px var(--flame-shadow)',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
                >
                  <Crown className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <span>{t('home.hero.btnAccounts')}</span>
                </Link>

                <Link
                  to="/resources"
                  className="h-12 px-6 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 border transition-colors duration-150"
                  style={{
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    borderColor: 'var(--border-default)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-strong)';
                    e.currentTarget.style.background = 'var(--bg-card-hover)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-default)';
                    e.currentTarget.style.background = 'var(--bg-card)';
                  }}
                >
                  <PackageOpen className="w-[18px] h-[18px]" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <span>{t('home.hero.btnResources')}</span>
                </Link>
              </div>

              {/* Quiet secondary navigation links */}
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                <Link
                  to="/other-items"
                  className="inline-flex items-center gap-1 transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  <span>{t('home.hero.quickOther', 'Інші товари та буст')}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
                <Link
                  to="/guarantees"
                  className="inline-flex items-center gap-1 transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  <span>{t('home.hero.quickGuarantees', 'Гарантії безпеки')}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>
            </div>

            {/* Right: Live Treasury Spotlight Card */}
            <div className="lg:col-span-6">
              {isLoadingAccounts ? (
                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                >
                  <div className="aspect-[16/9]" style={{ background: 'var(--bg-card-hover)' }} />
                  <div className="p-5 space-y-3">
                    <div className="h-5 w-2/3 rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                    <div className="h-4 w-full rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                    <div className="pt-3 flex items-center justify-between border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="h-6 w-24 rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                      <div className="h-9 w-28 rounded-lg" style={{ background: 'var(--bg-card-hover)' }} />
                    </div>
                  </div>
                </div>
              ) : spotlightAccount ? (
                <article
                  className="group relative rounded-2xl border overflow-hidden transition-colors duration-150"
                  style={{
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-default)',
                    boxShadow: '0 20px 50px -24px rgba(0, 0, 0, 0.7)',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                >
                  {/* Delicate warm flame top edge */}
                  <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px] z-20" />

                  {/* Clean card header above screenshot so badges never cover account stats */}
                  <div
                    className="flex items-center justify-between gap-2 px-4 py-2.5 border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span>{t('home.latestAccount.badge', 'Нове надходження')}</span>
                    </span>
                    <span className="font-mono text-xs font-medium" style={{ color: 'var(--gold)' }}>
                      #{spotlightAccount.id}
                    </span>
                  </div>

                  <Link
                    to={`/accounts/${spotlightAccount.id}`}
                    className="block relative aspect-[16/9] overflow-hidden"
                    style={{ background: 'var(--bg-input)' }}
                  >
                    {spotlightImg ? (
                      <img
                        src={spotlightImg}
                        alt={spotlightAccount.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Crown className="w-10 h-10" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                      </div>
                    )}
                  </Link>

                  <div className="p-4 sm:p-5">
                    <Link to={`/accounts/${spotlightAccount.id}`}>
                      <h2
                        className="text-base font-semibold line-clamp-1 mb-1.5 transition-colors duration-150"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {spotlightAccount.title}
                      </h2>
                    </Link>

                    <p className="text-sm line-clamp-2 mb-4 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {spotlightAccount.shortDesc || spotlightAccount.description}
                    </p>

                    {spotlightAccount.tags && spotlightAccount.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {spotlightAccount.tags.slice(0, 3).map(
                          (tag) =>
                            tag &&
                            tag.trim() && (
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
                            )
                        )}
                      </div>
                    )}

                    <div
                      className="flex items-center justify-between pt-4 border-t gap-3"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <PriceDisplay price={spotlightAccount.price} size="md" />
                      <Link
                        to={`/accounts/${spotlightAccount.id}`}
                        className="h-9 px-3.5 rounded-lg text-sm font-medium text-white inline-flex items-center gap-1.5 transition-colors duration-150"
                        style={{ background: 'var(--accent)' }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
                      >
                        <span>{t('home.latestAccount.viewBtn', 'Переглянути акаунт')}</span>
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </Link>
                    </div>
                  </div>
                </article>
              ) : (
                <div
                  className="relative rounded-2xl border p-6 overflow-hidden"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                >
                  <div aria-hidden="true" className="flame-top-edge absolute top-0 inset-x-0 h-[1px]" />
                  <h2 className="text-base font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    {t('home.latestAccount.emptyTitle', 'Каталог акаунтів оновлюється')}
                  </h2>
                  <p className="text-sm leading-relaxed mb-5" style={{ color: 'var(--text-secondary)' }}>
                    {t('home.latestAccount.emptyDesc', 'Нові пропозиції перевіряються гарантом та додаються щоденно.')}
                  </p>
                  <Link
                    to="/resources"
                    className="h-9 px-4 rounded-lg text-sm font-medium text-white inline-flex items-center gap-1.5 transition-colors duration-150"
                    style={{ background: 'var(--accent)' }}
                  >
                    <span>{t('home.hero.btnResources')}</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ========================================== */}
        {/* 2. FEATURED ACCOUNTS CATALOG               */}
        {/* ========================================== */}
        <section>
          <div
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 pb-4 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2
                className="text-2xl sm:text-[28px] font-semibold tracking-[-0.02em]"
                style={{ color: 'var(--text-primary)' }}
              >
                {t('home.hotAccounts.title', 'Актуальні акаунти')}
              </h2>
              <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                {t('home.hotAccounts.subtitle', 'Свіжі пропозиції, готові до передачі прямо зараз')}
              </p>
            </div>
            <Link
              to="/accounts"
              className="inline-flex items-center gap-1.5 text-sm font-medium transition-colors duration-150 self-start sm:self-auto"
              style={{ color: 'var(--gold)' }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.82')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
            >
              <span>{t('home.hotAccounts.allBtn', 'Всі акаунти')}</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
            </Link>
          </div>

          {isLoadingAccounts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border overflow-hidden"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                >
                  <div className="aspect-video" style={{ background: 'var(--bg-card-hover)' }} />
                  <div className="p-5 space-y-3">
                    <div className="h-5 w-3/4 rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                    <div className="h-4 w-full rounded-md" style={{ background: 'var(--bg-card-hover)' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : gridAccounts.length === 0 ? (
            <div
              className="text-center py-12 px-6 rounded-2xl border"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
            >
              <p className="text-sm font-medium mb-4" style={{ color: 'var(--text-secondary)' }}>
                {t('home.hotAccounts.empty', 'Наразі всі акаунти розпродані або оновлюються.')}
              </p>
              <Link
                to="/resources"
                className="h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm font-medium text-white transition-colors duration-150"
                style={{ background: 'var(--accent)' }}
              >
                <span>{t('home.hero.btnResources', 'Купити ресурси')}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {gridAccounts.map((acc) => {
                const firstImg = acc.images && acc.images.length > 0 ? getImageUrl(acc.images[0]) : null;

                return (
                  <article
                    key={acc.id}
                    className="group rounded-2xl overflow-hidden flex flex-col border transition-colors duration-150"
                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                  >
                    <Link
                      to={`/accounts/${acc.id}`}
                      className="relative aspect-video overflow-hidden flex items-center justify-center"
                      style={{ background: 'var(--bg-input)' }}
                    >
                      {firstImg ? (
                        <img
                          src={firstImg}
                          alt={acc.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <Crown className="w-10 h-10" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                      )}
                      <span
                        className="absolute top-3 left-3 px-2.5 py-0.5 rounded-lg font-mono text-xs font-medium backdrop-blur-md border"
                        style={{
                          background: 'rgba(9, 13, 20, 0.78)',
                          borderColor: 'rgba(255, 255, 255, 0.14)',
                          color: 'var(--gold)',
                        }}
                      >
                        #{acc.id}
                      </span>
                    </Link>

                    <div className="p-5 flex flex-col flex-1">
                      <Link to={`/accounts/${acc.id}`}>
                        <h3 className="text-base font-semibold mb-1.5 line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                          {acc.title}
                        </h3>
                      </Link>
                      <p className="text-sm mb-4 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {acc.shortDesc || acc.description}
                      </p>

                      {acc.tags && acc.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-4 mt-auto">
                          {acc.tags.slice(0, 3).map(
                            (tag) =>
                              tag &&
                              tag.trim() && (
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
                              )
                          )}
                        </div>
                      )}

                      <div
                        className="flex items-center justify-between pt-4 mt-auto border-t gap-3"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <PriceDisplay price={acc.price} size="md" />
                        <Link
                          to={`/accounts/${acc.id}`}
                          className="h-9 px-3.5 rounded-lg text-sm font-medium text-white inline-flex items-center transition-colors duration-150"
                          style={{ background: 'var(--accent)' }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-hover)')}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--accent)')}
                        >
                          {t('home.hotAccounts.details', 'Детальніше')}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ========================================== */}
        {/* 3. TRUST & GUARANTEES STRIP                */}
        {/* ========================================== */}
        <section>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {trustItems.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="relative rounded-2xl p-6 border transition-colors duration-150 overflow-hidden"
                  style={{
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-default)',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--border-strong)')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-default)')}
                >
                  <div
                    className="w-10 h-10 rounded-[10px] flex items-center justify-center mb-4 border"
                    style={{
                      background: 'var(--gold-muted)',
                      borderColor: 'rgba(245, 158, 11, 0.25)',
                      color: 'var(--gold)',
                    }}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-base font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Home;
