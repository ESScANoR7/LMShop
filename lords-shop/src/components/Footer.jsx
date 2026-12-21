import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, MessageCircle, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const Footer = () => {
  const { t } = useTranslation();
  const currentYear = new Date().getFullYear();

  return (
    <footer
      className="pt-12 pb-8 mt-auto border-t"
      style={{
        background: 'var(--bg-base)',
        borderColor: 'var(--border-default)',
      }}
    >
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          {/* Brand */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <img src="/logo.png" alt="LordTreasury" className="w-8 h-8 object-contain select-none" />
              <h3 className="text-lg font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Lord<span style={{ color: 'var(--gold)' }}>Treasury</span>
              </h3>
            </div>
            <p className="text-sm leading-relaxed max-w-xs" style={{ color: 'var(--text-secondary)' }}>
              {t('footer.aboutDesc')}
            </p>
          </div>

          {/* Navigation */}
          <div>
            <h4 className="text-sm font-semibold mb-3.5" style={{ color: 'var(--text-primary)' }}>
              {t('footer.navTitle')}
            </h4>
            <ul className="space-y-2">
              {[
                { to: '/', label: t('footer.navHome') },
                { to: '/accounts', label: t('footer.navAccounts') },
                { to: '/resources', label: t('footer.navResources') },
                { to: '/other-items', label: t('footer.navSpecial') },
              ].map(({ to, label }) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="text-sm transition-colors duration-150"
                    style={{ color: 'var(--text-secondary)' }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Clients */}
          <div>
            <h4 className="text-sm font-semibold mb-3.5" style={{ color: 'var(--text-primary)' }}>
              {t('footer.clientTitle')}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link
                  to="/guarantees"
                  className="text-sm transition-colors duration-150 inline-flex items-center gap-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <span>{t('footer.clientGuarantees')}</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/terms"
                  className="text-sm transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  {t('footer.clientTerms')}
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="text-sm transition-colors duration-150"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  {t('footer.clientPrivacy')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h4 className="text-sm font-semibold mb-3.5" style={{ color: 'var(--text-primary)' }}>
              {t('footer.supportTitle')}
            </h4>
            <ul className="space-y-2.5">
              <li>
                <a
                  href="https://t.me/ALTLM1"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 text-sm px-3 py-2.5 rounded-xl border transition-colors duration-150"
                  style={{
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-default)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = 'var(--text-primary)';
                    e.currentTarget.style.borderColor = 'var(--border-strong)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--text-secondary)';
                    e.currentTarget.style.borderColor = 'var(--border-default)';
                  }}
                >
                  <MessageCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} style={{ color: 'var(--text-accent)' }} />
                  <span className="truncate">{t('footer.tgSupport')}</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:lordtreasury@gmail.com"
                  className="flex items-center gap-2.5 text-sm px-3 py-2.5 rounded-xl border transition-colors duration-150"
                  style={{
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-default)',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = 'var(--text-primary)';
                    e.currentTarget.style.borderColor = 'var(--border-strong)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--text-secondary)';
                    e.currentTarget.style.borderColor = 'var(--border-default)';
                  }}
                >
                  <Mail className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} style={{ color: 'var(--gold)' }} />
                  <span className="truncate">lordtreasury@gmail.com</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div
          className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {t('footer.copyright', { year: currentYear })}
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open_cookie_settings'))}
              className="text-xs transition-colors duration-150 hover:underline cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {t('cookie.footerLink', 'Налаштування cookie')}
            </button>
            <div className="flex gap-1.5">
              {['USDT', 'VISA'].map((label) => (
                <span
                  key={label}
                  className="px-2 py-0.5 rounded-md font-mono text-[10px] font-medium border"
                  style={{
                    background: 'var(--bg-card)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
