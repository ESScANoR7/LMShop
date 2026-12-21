import { getImageUrl } from '../config/api';
import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  User,
  ShoppingCart,
  Globe,
  Menu,
  X,
  Coins,
  Scale,
  LogOut,
  ChevronDown,
  Check,
  MessageCircle,
  Ticket,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { useTheme, THEMES } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { useActiveTicket } from '../context/ActiveTicketContext';

const Header = () => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isCurrMenuOpen, setIsCurrMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const currMenuRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const themeMenuRef = useRef(null);
  const langMenuRef = useRef(null);

  const { currency, setCurrency } = useCurrency();
  const { cart = [] } = useCart() || {};
  const { isLoggedIn, user, logout } = useAuth();
  const { activeCount: activeTicketCount, focusOrder: activeFocusOrder, hasUnreadAdminMsg } = useActiveTicket();
  const { compareList = [] } = useCompare() || {};
  const { theme, setTheme, themes } = useTheme();

  const availableThemes = themes || THEMES;
  const currentThemeObj = availableThemes.find((item) => item.id === theme) || availableThemes[0];
  const getThemeLabel = (tObj) => ({
    name: t(`themes.${tObj.id}.name`, tObj.name),
    desc: t(`themes.${tObj.id}.desc`, tObj.desc),
  });
  const currentThemeLabel = getThemeLabel(currentThemeObj);

  const languages = [
    { code: 'ua', label: 'UA', name: 'Українська' },
    { code: 'en', label: 'EN', name: 'English' },
    { code: 'de', label: 'DE', name: 'Deutsch' },
  ];
  const rawLang = (i18n.language || 'ua').toLowerCase();
  const currentLang = rawLang.startsWith('en') ? 'en' : rawLang.startsWith('de') ? 'de' : 'ua';
  const currentLangObj = languages.find((l) => l.code === currentLang) || languages[0];

  const currencies = [
    { code: 'USD', symbol: '$', name: 'US Dollar' },
    { code: 'UAH', symbol: '₴', name: 'Hryvnia' },
  ];

  const navLinks = [
    { to: '/', label: t('nav.home'), exact: true },
    { to: '/resources', label: t('nav.resources') },
    { to: '/other-items', label: t('nav.otherItems') },
    { to: '/accounts', label: t('nav.accounts') },
  ];

  const isRouteActive = (to, exact = false) => {
    if (exact) return location.pathname === to;
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target)) {
        setIsThemeMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setIsLangMenuOpen(false);
      }
      if (currMenuRef.current && !currMenuRef.current.contains(e.target)) {
        setIsCurrMenuOpen(false);
      }
    };
    if (isThemeMenuOpen || isLangMenuOpen || isCurrMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isThemeMenuOpen, isLangMenuOpen, isCurrMenuOpen]);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    const qLower = q.toLowerCase();
    const accountKeywords = ['акаунт', 'account', 'acc', 'аккаунт', 'акк', 'перс'];
    const resourceKeywords = ['ресурс', 'resource', 'rss', 'res', 'дерево', 'їжа', 'камінь', 'залізо', 'food', 'wood', 'stone'];
    const gemsKeywords = ['самоцвіт', 'gem', 'gems', 'jewel', 'кристал'];
    const otherKeywords = ['інше', 'other', 'oth', 'предмет', 'item', 'пакет', 'bundle'];

    let targetPage = '/accounts';
    if (resourceKeywords.some((kw) => qLower.includes(kw))) targetPage = '/resources';
    else if (gemsKeywords.some((kw) => qLower.includes(kw))) targetPage = '/accounts';
    else if (otherKeywords.some((kw) => qLower.includes(kw))) targetPage = '/other-items';
    else if (accountKeywords.some((kw) => qLower.includes(kw))) targetPage = '/accounts';

    navigate(`${targetPage}?search=${encodeURIComponent(q)}`);
    setSearchQuery('');
    setIsMobileMenuOpen(false);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch(e);
    if (e.key === 'Escape') setSearchQuery('');
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const handleLogout = () => {
    logout();
    setIsMobileMenuOpen(false);
    navigate('/profile');
  };

  const profileTarget =
    hasUnreadAdminMsg && activeFocusOrder
      ? `/profile?tab=orders&order_id=${activeFocusOrder.id}`
      : '/profile';

  const popoverStyle = {
    background: 'var(--bg-elevated)',
    borderColor: 'var(--border-default)',
    boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
  };

  return (
    <header className="lords-header sticky top-0 z-50 w-full">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 flex-shrink-0 transition-opacity duration-150 hover:opacity-85"
        >
          <img
            src="/logo.png"
            alt="LordTreasury"
            className="h-9 w-9 md:h-10 md:w-10 object-contain select-none"
          />
          <span className="lords-logo hidden sm:inline text-base md:text-[17px]">
            Lord<span style={{ color: 'var(--gold)' }}>Treasury</span>
          </span>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6 flex-shrink-0" aria-label="Main navigation">
          {navLinks.map((item) => {
            const active = isRouteActive(item.to, item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`lords-nav-link ${active ? 'lords-nav-link-active' : ''}`}
              >
                {item.label}
              </Link>
            );
          })}

          {false && (
            <Link to="/calculator" className="lords-nav-link">
              {t('nav.calculator')}
            </Link>
          )}
        </nav>

        {/* Right toolbar */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Desktop Search */}
          <div className="relative hidden xl:block" ref={searchRef}>
            <form onSubmit={handleSearch}>
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                strokeWidth={1.75}
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('header.search')}
                className="lords-input h-9 text-sm pl-9 pr-3 w-40 2xl:w-52"
              />
            </form>
          </div>

          {/* Theme Switcher */}
          <div className="relative" ref={themeMenuRef}>
            <button
              type="button"
              onClick={() => {
                setIsThemeMenuOpen((prev) => !prev);
                setIsLangMenuOpen(false);
                setIsCurrMenuOpen(false);
                setIsMobileMenuOpen(false);
              }}
              className="theme-toggle-btn"
              title={t('themes.buttonTitle', {
                name: currentThemeLabel.name,
                defaultValue: `Тема: ${currentThemeLabel.name}`,
              })}
              aria-label={t('themes.title', 'Тема')}
            >
              <span
                className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                style={{ backgroundColor: currentThemeObj.accentColor }}
              />
            </button>

            {isThemeMenuOpen && (
              <div
                className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto top-11 w-48 rounded-xl p-1.5 border z-50 flex flex-col gap-0.5"
                style={popoverStyle}
              >
                <div
                  className="px-2.5 py-1.5 text-xs font-medium flex items-center justify-between"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{t('themes.title', 'Тема')}</span>
                  <span className="font-mono text-[11px]">{availableThemes.length}</span>
                </div>
                {availableThemes.map((tObj) => {
                  const isActive = (theme || 'blue') === tObj.id;
                  const label = getThemeLabel(tObj);
                  return (
                    <button
                      key={tObj.id}
                      type="button"
                      onClick={() => {
                        setTheme(tObj.id);
                        setIsThemeMenuOpen(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors duration-150 text-left cursor-pointer"
                      style={
                        isActive
                          ? {
                              background: 'var(--accent-muted)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-accent)',
                            }
                          : {
                              color: 'var(--text-primary)',
                              border: '1px solid transparent',
                            }
                      }
                      onMouseEnter={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full ring-1 ring-white/25 flex-shrink-0"
                          style={{ backgroundColor: tObj.accentColor }}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-xs truncate leading-tight">{label.name}</div>
                          <div className="text-[11px] truncate leading-tight" style={{ color: 'var(--text-muted)' }}>
                            {label.desc}
                          </div>
                        </div>
                      </div>
                      {isActive && (
                        <Check className="w-3.5 h-3.5 flex-shrink-0 ml-2" strokeWidth={2} style={{ color: 'var(--text-accent)' }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Language Switcher */}
          <div className="relative" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => {
                setIsLangMenuOpen((prev) => !prev);
                setIsThemeMenuOpen(false);
                setIsCurrMenuOpen(false);
                setIsMobileMenuOpen(false);
              }}
              className="h-9 px-2.5 rounded-[10px] flex items-center gap-1.5 text-xs font-medium border transition-colors duration-150 cursor-pointer"
              style={{
                background: 'var(--bg-card)',
                borderColor: isLangMenuOpen ? 'var(--border-strong)' : 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              title={t('header.language', 'Мова')}
            >
              <Globe className="w-3.5 h-3.5" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <span className="font-mono text-xs font-medium">{currentLangObj.label}</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${isLangMenuOpen ? 'rotate-180' : ''}`}
                strokeWidth={1.75}
                style={{ color: 'var(--text-muted)' }}
              />
            </button>

            {isLangMenuOpen && (
              <div
                className="absolute right-0 top-11 w-44 rounded-xl p-1.5 border z-50 flex flex-col gap-0.5"
                style={popoverStyle}
              >
                <div
                  className="px-2.5 py-1.5 text-xs font-medium flex items-center justify-between"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{t('header.language', 'Мова')}</span>
                  <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
                </div>
                {languages.map((l) => {
                  const isActive = currentLang === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        i18n.changeLanguage(l.code);
                        localStorage.setItem('i18nextLng', l.code);
                        setIsLangMenuOpen(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors duration-150 text-left cursor-pointer"
                      style={
                        isActive
                          ? {
                              background: 'var(--accent-muted)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-accent)',
                            }
                          : {
                              color: 'var(--text-primary)',
                              border: '1px solid transparent',
                            }
                      }
                      onMouseEnter={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <span className="font-medium">{l.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {l.label}
                        </span>
                        {isActive && (
                          <Check className="w-3.5 h-3.5" strokeWidth={2} style={{ color: 'var(--text-accent)' }} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Currency Switcher */}
          <div className="relative" ref={currMenuRef}>
            <button
              type="button"
              onClick={() => {
                setIsCurrMenuOpen((prev) => !prev);
                setIsLangMenuOpen(false);
                setIsThemeMenuOpen(false);
                setIsMobileMenuOpen(false);
              }}
              className="h-9 w-9 rounded-[10px] flex items-center justify-center text-sm font-mono font-semibold border transition-colors duration-150 cursor-pointer"
              style={{
                background: 'var(--bg-card)',
                borderColor: isCurrMenuOpen ? 'var(--border-strong)' : 'var(--border-default)',
                color: currency === 'UAH' ? 'var(--gold)' : 'var(--text-primary)',
              }}
              title={t('nav.currency', 'Валюта')}
            >
              {currency === 'UAH' ? '₴' : '$'}
            </button>

            {isCurrMenuOpen && (
              <div
                className="absolute right-0 top-11 w-44 rounded-xl p-1.5 border z-50 flex flex-col gap-0.5"
                style={popoverStyle}
              >
                <div
                  className="px-2.5 py-1.5 text-xs font-medium flex items-center justify-between"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{t('nav.currency', 'Валюта')}</span>
                  <Coins className="w-3.5 h-3.5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                </div>
                {currencies.map((c) => {
                  const isActive = currency === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setCurrency(c.code);
                        setIsCurrMenuOpen(false);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors duration-150 text-left cursor-pointer"
                      style={
                        isActive
                          ? {
                              background: 'var(--accent-muted)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-accent)',
                            }
                          : {
                              color: 'var(--text-primary)',
                              border: '1px solid transparent',
                            }
                      }
                      onMouseEnter={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-sm w-4 text-center" style={{ color: 'var(--gold)' }}>
                          {c.symbol}
                        </span>
                        <span className="font-medium">{c.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {c.code}
                        </span>
                        {isActive && (
                          <Check className="w-3.5 h-3.5" strokeWidth={2} style={{ color: 'var(--text-accent)' }} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span className="hidden sm:block h-5 w-px mx-0.5" style={{ background: 'var(--border-default)' }} />

          {/* User Actions: Profile, Compare, Cart */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isLoggedIn && user ? (
              <>
                {/* Mobile active-ticket quick link */}
                {activeTicketCount > 0 && activeFocusOrder && (
                  <Link
                    to={`/profile?tab=orders&order_id=${activeFocusOrder.id}`}
                    className="sm:hidden relative flex items-center justify-center w-9 h-9 rounded-[10px] border transition-colors duration-150"
                    style={
                      hasUnreadAdminMsg
                        ? {
                            background: 'rgba(245, 158, 11, 0.14)',
                            borderColor: 'rgba(245, 158, 11, 0.45)',
                            color: 'var(--gold)',
                          }
                        : {
                            background: 'var(--accent-muted)',
                            borderColor: 'var(--border-accent)',
                            color: 'var(--text-accent)',
                          }
                    }
                    title={
                      hasUnreadAdminMsg
                        ? t('ticketAlert.newMessageTitle', { id: activeFocusOrder.id })
                        : t('ticketAlert.openTicketTitle', { id: activeFocusOrder.id })
                    }
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
                    <span
                      className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-semibold flex items-center justify-center ${
                        hasUnreadAdminMsg ? 'bg-rose-500 text-white' : 'bg-amber-500 text-zinc-950'
                      }`}
                    >
                      {activeTicketCount}
                    </span>
                  </Link>
                )}

                {/* Desktop Profile & Balance Pill */}
                <Link
                  to={profileTarget}
                  className="hidden sm:flex relative h-10 items-center gap-2.5 px-3 rounded-[10px] border transition-colors duration-150 flex-shrink-0"
                  style={{
                    background: 'var(--gold-muted)',
                    borderColor: 'rgba(245, 158, 11, 0.28)',
                  }}
                >
                  {activeTicketCount > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-semibold flex items-center justify-center border ${
                        hasUnreadAdminMsg ? 'bg-rose-500 text-white' : 'bg-amber-500 text-zinc-950'
                      }`}
                      style={{ borderColor: 'var(--bg-base)' }}
                      title={
                        activeFocusOrder
                          ? hasUnreadAdminMsg
                            ? t('ticketAlert.newMessageTitle', { id: activeFocusOrder.id })
                            : t('ticketAlert.openTicketTitle', { id: activeFocusOrder.id })
                          : ''
                      }
                    >
                      {activeTicketCount}
                    </span>
                  )}

                  <div className="flex flex-col items-end justify-center leading-tight">
                    <span
                      className="text-[11px] font-medium max-w-[136px] truncate whitespace-nowrap"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {user.username}
                    </span>
                    <span
                      className="text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--gold)' }}
                    >
                      {user.balance?.toFixed(2) || '0.00'} USDT
                    </span>
                  </div>

                  {user?.avatar ? (
                    <img
                      src={getImageUrl(user.avatar)}
                      alt={user.username}
                      className="w-7 h-7 rounded-lg object-cover border flex-shrink-0"
                      style={{ borderColor: 'rgba(245, 158, 11, 0.35)' }}
                    />
                  ) : (
                    <Coins className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  )}
                </Link>

                {/* Desktop Logout */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden sm:flex items-center justify-center w-10 h-10 rounded-[10px] border transition-colors duration-150 cursor-pointer flex-shrink-0"
                  style={{
                    background: 'var(--danger-muted)',
                    borderColor: 'rgba(239, 68, 68, 0.25)',
                    color: 'var(--danger)',
                  }}
                  title={t('header.logout', 'Вийти')}
                  aria-label={t('header.logout', 'Вийти')}
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </>
            ) : (
              <Link
                to="/profile"
                className="h-9 px-2.5 rounded-[10px] border flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-strong)';
                  e.currentTarget.style.background = 'var(--bg-card-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = 'var(--border-default)';
                  e.currentTarget.style.background = 'var(--bg-card)';
                }}
                title={t('header.profile')}
              >
                <User className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
                <span className="hidden xl:inline">{t('header.profile')}</span>
              </Link>
            )}

            {/* Compare */}
            <Link
              to="/compare"
              className="relative h-9 w-9 2xl:w-auto 2xl:px-2.5 rounded-[10px] border flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150 flex-shrink-0"
              title={t('nav.compare', 'Порівняння акаунтів')}
              style={{
                background: 'var(--bg-card)',
                borderColor: compareList?.length > 0 ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-default)',
                color: compareList?.length > 0 ? 'var(--gold)' : 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-strong)';
                e.currentTarget.style.color = 'var(--gold)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor =
                  compareList?.length > 0 ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-default)';
                e.currentTarget.style.color = compareList?.length > 0 ? 'var(--gold)' : 'var(--text-secondary)';
              }}
            >
              <Scale className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden 2xl:inline whitespace-nowrap">{t('header.compare', 'Порівняти')}</span>
              {compareList?.length > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-semibold flex items-center justify-center"
                  style={{ background: 'var(--gold)', color: '#090d14' }}
                >
                  {compareList.length}
                </span>
              )}
            </Link>

            {/* Cart */}
            <Link
              to="/cart"
              className="relative h-9 w-9 2xl:w-auto 2xl:px-2.5 rounded-[10px] border flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150 flex-shrink-0"
              title={t('header.cart')}
              style={{
                background: 'var(--bg-card)',
                borderColor: cart?.length > 0 ? 'var(--border-accent)' : 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-strong)';
                e.currentTarget.style.background = 'var(--bg-card-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor =
                  cart?.length > 0 ? 'var(--border-accent)' : 'var(--border-default)';
                e.currentTarget.style.background = 'var(--bg-card)';
              }}
            >
              <ShoppingCart className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-secondary)' }} />
              <span className="hidden 2xl:inline whitespace-nowrap">{t('header.cart')}</span>
              {cart?.length > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-semibold text-white flex items-center justify-center"
                  style={{ background: 'var(--accent)' }}
                >
                  {cart.length}
                </span>
              )}
            </Link>
          </div>

          {/* Mobile Burger */}
          <button
            type="button"
            className="md:hidden h-9 w-9 rounded-[10px] border flex items-center justify-center transition-colors duration-150 cursor-pointer"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            onClick={() => {
              setIsMobileMenuOpen((prev) => !prev);
              setIsThemeMenuOpen(false);
              setIsLangMenuOpen(false);
              setIsCurrMenuOpen(false);
            }}
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" strokeWidth={1.75} /> : <Menu className="w-5 h-5" strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {isMobileMenuOpen && (
        <div
          className="md:hidden absolute top-16 left-0 w-full px-4 py-4 flex flex-col gap-3 border-b z-40"
          style={{
            background: 'var(--bg-base)',
            borderColor: 'var(--border-default)',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.55)',
          }}
        >
          {/* Mobile Account Card */}
          {isLoggedIn && user ? (
            <div
              className="flex items-center justify-between p-3.5 rounded-xl border"
              style={{
                background: 'var(--gold-muted)',
                borderColor: 'rgba(245, 158, 11, 0.28)',
              }}
            >
              <Link
                to={activeTicketCount > 0 && activeFocusOrder ? `/profile?tab=orders&order_id=${activeFocusOrder.id}` : '/profile'}
                onClick={closeMobileMenu}
                className="flex items-center gap-3 flex-1 min-w-0"
              >
                <div
                  className="relative w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 border"
                  style={{ background: 'rgba(245, 158, 11, 0.14)', borderColor: 'rgba(245, 158, 11, 0.28)' }}
                >
                  <Coins className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  {activeTicketCount > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-semibold flex items-center justify-center ${
                        hasUnreadAdminMsg ? 'bg-rose-500 text-white' : 'bg-amber-500 text-zinc-950'
                      }`}
                    >
                      {activeTicketCount}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {user.username}
                  </div>
                  <div
                    className="text-xs font-medium flex items-center gap-1 mt-0.5"
                    style={{ color: hasUnreadAdminMsg ? 'var(--gold)' : 'var(--text-secondary)' }}
                  >
                    {activeTicketCount > 0 && activeFocusOrder ? (
                      <>
                        {hasUnreadAdminMsg ? (
                          <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : (
                          <Ticket className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                        <span className="font-mono">#{activeFocusOrder.id}</span>
                      </>
                    ) : (
                      <span>{t('header.profile', 'Профіль')}</span>
                    )}
                  </div>
                </div>
              </Link>
              <div className="flex items-center gap-2.5 flex-shrink-0">
                <div className="text-base font-mono font-semibold tabular-nums" style={{ color: 'var(--gold)' }}>
                  ${user.balance?.toFixed(2) || '0.00'}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center w-9 h-9 rounded-lg border transition-colors duration-150"
                  style={{
                    background: 'var(--danger-muted)',
                    borderColor: 'rgba(239, 68, 68, 0.28)',
                    color: 'var(--danger)',
                  }}
                  title={t('header.logout', 'Вийти')}
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ) : (
            <Link
              to="/profile"
              onClick={closeMobileMenu}
              className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium border transition-colors duration-150"
              style={{
                color: 'var(--text-primary)',
                borderColor: 'var(--border-default)',
                background: 'var(--bg-card)',
              }}
            >
              <User className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
              <span>{t('nav.login', 'Увійти в кабінет')}</span>
            </Link>
          )}

          {/* Mobile Nav Links */}
          <nav className="flex flex-col divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {navLinks.map((item) => {
              const active = isRouteActive(item.to, item.exact);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={closeMobileMenu}
                  className="py-2.5 px-1 text-base flex items-center justify-between transition-colors duration-150"
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: active ? 600 : 500,
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span>{item.label}</span>
                  {active && <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--gold)' }} />}
                </Link>
              );
            })}
          </nav>

          {/* Mobile Compare Button */}
          <Link
            to="/compare"
            onClick={closeMobileMenu}
            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors duration-150"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border-default)',
              color: 'var(--gold)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <Scale className="w-4 h-4" strokeWidth={1.75} />
              <span>{t('nav.compare', 'Порівняння акаунтів')}</span>
            </div>
            {compareList?.length > 0 && (
              <span
                className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md"
                style={{ background: 'var(--gold)', color: '#090d14' }}
              >
                {compareList.length}
              </span>
            )}
          </Link>

          {/* Mobile Language & Currency */}
          <div className="grid grid-cols-1 gap-2.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-medium flex items-center gap-2">
                <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{t('header.language', 'Мова')}</span>
              </span>
              <div className="flex gap-1.5">
                {languages.map((l) => {
                  const isActive = currentLang === l.code;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        i18n.changeLanguage(l.code);
                        localStorage.setItem('i18nextLng', l.code);
                      }}
                      className="h-8 px-2.5 rounded-lg font-mono text-xs font-medium border transition-colors duration-150"
                      style={
                        isActive
                          ? {
                              background: 'var(--accent-muted)',
                              color: 'var(--text-primary)',
                              borderColor: 'var(--border-accent)',
                            }
                          : {
                              background: 'var(--bg-card)',
                              color: 'var(--text-secondary)',
                              borderColor: 'var(--border-default)',
                            }
                      }
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-medium flex items-center gap-2">
                <Coins className="w-3.5 h-3.5" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                <span>{t('nav.currency', 'Валюта')}</span>
              </span>
              <div className="flex gap-1.5">
                {currencies.map((c) => {
                  const isActive = currency === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setCurrency(c.code)}
                      className="h-8 px-2.5 rounded-lg font-mono text-xs font-medium border transition-colors duration-150 flex items-center gap-1"
                      style={
                        isActive
                          ? {
                              background: 'var(--accent-muted)',
                              color: 'var(--text-primary)',
                              borderColor: 'var(--border-accent)',
                            }
                          : {
                              background: 'var(--bg-card)',
                              color: 'var(--text-secondary)',
                              borderColor: 'var(--border-default)',
                            }
                      }
                    >
                      <span style={{ color: 'var(--gold)' }}>{c.symbol}</span>
                      <span>{c.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mobile Search */}
          <form className="relative w-full" onSubmit={handleSearch}>
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              strokeWidth={1.75}
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('header.search')}
              className="lords-input w-full h-10 pl-9 pr-3 text-sm"
            />
          </form>
        </div>
      )}
    </header>
  );
};

export default Header;
