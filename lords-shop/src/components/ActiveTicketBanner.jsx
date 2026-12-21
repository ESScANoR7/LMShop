import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, ArrowRight, Ticket } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useActiveTicket } from '../context/ActiveTicketContext';

/**
 * Глобальна адаптивна плашка (ПК + Мобільна версія) під Header на всіх сторінках сайту.
 * Повідомляє клієнта про відкритий тікет або нове повідомлення від адміністратора в замовленні #ID.
 */
const ActiveTicketBanner = () => {
  const { activeCount, focusOrder, hasUnreadAdminMsg } = useActiveTicket();
  const location = useLocation();
  const { t } = useTranslation();

  if (!activeCount || !focusOrder) return null;

  if (location.pathname.startsWith('/profile') || location.pathname.startsWith('/admin')) {
    return null;
  }

  const extraCount = Math.max(0, activeCount - 1);
  const targetUrl = `/profile?tab=orders&order_id=${focusOrder.id}`;

  return (
    <div translate="no" className="w-full max-w-7xl mx-auto px-4 sm:px-6 pt-3 notranslate">
      <Link
        to={targetUrl}
        className="group relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors duration-150"
        style={{
          background: hasUnreadAdminMsg
            ? 'linear-gradient(90deg, rgba(245, 158, 11, 0.11) 0%, var(--bg-card) 65%)'
            : 'var(--bg-card)',
          borderColor: hasUnreadAdminMsg ? 'rgba(245, 158, 11, 0.36)' : 'var(--border-accent)',
        }}
      >
        {/* Subtle left accent rail */}
        <span
          className="absolute left-0 top-0 bottom-0 w-[3px]"
          style={{ background: hasUnreadAdminMsg ? 'var(--gold)' : 'var(--accent)' }}
        />

        <div className="flex items-start sm:items-center gap-3 min-w-0 pl-1">
          <div
            className="relative w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border"
            style={
              hasUnreadAdminMsg
                ? {
                    background: 'var(--gold-muted)',
                    borderColor: 'rgba(245, 158, 11, 0.32)',
                    color: 'var(--gold)',
                  }
                : {
                    background: 'var(--accent-muted)',
                    borderColor: 'var(--border-accent)',
                    color: 'var(--text-accent)',
                  }
            }
          >
            {hasUnreadAdminMsg ? (
              <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Ticket className="w-4 h-4" strokeWidth={1.75} />
            )}
            <span
              className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${
                hasUnreadAdminMsg ? 'bg-rose-500' : 'bg-amber-400'
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div
              className="text-xs sm:text-sm font-semibold leading-snug flex items-center gap-2 flex-wrap"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>
                {hasUnreadAdminMsg
                  ? t('ticketAlert.newMessageTitle', {
                      id: focusOrder.id,
                      defaultValue: `У вас є нове повідомлення в замовленні #${focusOrder.id}`,
                    })
                  : t('ticketAlert.openTicketTitle', {
                      id: focusOrder.id,
                      defaultValue: `У вас є відкритий тікет по замовленню #${focusOrder.id}`,
                    })}
              </span>
              {extraCount > 0 && (
                <span
                  className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md border"
                  style={{
                    background: 'var(--bg-base)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--gold)',
                  }}
                >
                  {t('ticketAlert.moreTickets', { count: extraCount, defaultValue: `(+ ще ${extraCount})` })}
                </span>
              )}
            </div>
            <p className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
              {hasUnreadAdminMsg
                ? t('ticketAlert.newMessageSub', 'Адміністратор відповів у тікеті — відкрийте чат у профілі')
                : t('ticketAlert.openTicketSub', 'Перейдіть у профіль, щоб переглянути статус або написати в чат')}
            </p>
          </div>
        </div>

        <div
          className="w-full sm:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity duration-150 group-hover:opacity-90"
          style={
            hasUnreadAdminMsg
              ? { background: 'var(--gold)', color: '#090d14' }
              : { background: 'var(--accent)', color: '#ffffff' }
          }
        >
          <span>
            {hasUnreadAdminMsg
              ? t('ticketAlert.openChatBtn', 'Відкрити чат')
              : t('ticketAlert.openTicketBtn', 'Відкрити тікет')}
          </span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </div>
      </Link>
    </div>
  );
};

export default ActiveTicketBanner;
