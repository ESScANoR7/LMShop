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

  // Не дублюємо банер, якщо клієнт уже в Профілі або в Адмінці
  if (location.pathname.startsWith('/profile') || location.pathname.startsWith('/admin')) {
    return null;
  }

  const extraCount = Math.max(0, activeCount - 1);
  const targetUrl = `/profile?tab=orders&order_id=${focusOrder.id}`;

  return (
    <div translate="no" className="w-full px-3 sm:px-4 pt-3 notranslate animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="container mx-auto">
        <Link
          to={targetUrl}
          className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 px-3.5 sm:px-5 py-3 rounded-2xl border transition-all shadow-lg ${
            hasUnreadAdminMsg
              ? 'bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/10 border-amber-500/55 hover:border-amber-400 shadow-amber-950/30'
              : 'bg-gradient-to-r from-blue-600/15 via-indigo-600/10 to-slate-900/80 border-blue-500/40 hover:border-blue-400/70 shadow-blue-950/20'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                hasUnreadAdminMsg
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-blue-500/20 border-blue-400/40 text-blue-300'
              }`}
            >
              {hasUnreadAdminMsg ? (
                <MessageCircle className="w-5 h-5" />
              ) : (
                <Ticket className="w-5 h-5" />
              )}
              <span
                className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${
                  hasUnreadAdminMsg ? 'bg-rose-500 animate-ping' : 'bg-amber-400 animate-pulse'
                }`}
              />
              {hasUnreadAdminMsg && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-black text-white leading-snug flex items-center gap-1.5 flex-wrap">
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
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white/10 text-amber-300 border border-white/15">
                    {t('ticketAlert.moreTickets', { count: extraCount, defaultValue: `(+ ще ${extraCount})` })}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300/90 mt-0.5 leading-snug">
                {hasUnreadAdminMsg
                  ? t('ticketAlert.newMessageSub', 'Адміністратор відповів у тікеті — відкрийте чат у профілі')
                  : t('ticketAlert.openTicketSub', 'Перейдіть у профіль, щоб переглянути статус або написати в чат')}
              </p>
            </div>
          </div>

          <div
            className={`w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 transition-transform group-hover:translate-x-0.5 ${
              hasUnreadAdminMsg
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-900/30'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-900/30'
            }`}
          >
            <span>
              {hasUnreadAdminMsg
                ? t('ticketAlert.openChatBtn', 'Відкрити чат')
                : t('ticketAlert.openTicketBtn', 'Відкрити тікет')}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </Link>
      </div>
    </div>
  );
};

export default ActiveTicketBanner;
