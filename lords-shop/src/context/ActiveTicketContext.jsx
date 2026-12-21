import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { API_ENDPOINTS, getFullUrl } from '../config/api';

const SEEN_STORAGE_KEY = 'seen_ticket_admin_msgs_v1';

export function getSeenAdminMsgs() {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function markTicketAdminMsgSeen(orderId, adminMsgId) {
  if (!orderId || !adminMsgId) return;
  try {
    const current = getSeenAdminMsgs();
    const prevVal = Number(current[String(orderId)] || 0);
    if (Number(adminMsgId) > prevVal) {
      current[String(orderId)] = Number(adminMsgId);
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(current));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ticket-seen-updated', { detail: { orderId, adminMsgId } }));
      }
    }
  } catch {}
}

const ActiveTicketContext = createContext({
  activeCount: 0,
  orders: [],
  focusOrder: null,
  hasUnreadAdminMsg: false,
  unreadCount: 0,
  refreshSummary: () => {},
});

export const ActiveTicketProvider = ({ children }) => {
  const { isLoggedIn, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [orders, setOrders] = useState([]);
  const [seenMap, setSeenMap] = useState(() => getSeenAdminMsgs());
  const toastedMsgIdsRef = useRef(new Set());
  const locationPathRef = useRef(location.pathname);

  useEffect(() => {
    locationPathRef.current = location.pathname;
  }, [location.pathname]);

  const refreshSummary = useCallback(async () => {
    if (!isLoggedIn || !user?.id) {
      setOrders([]);
      return;
    }
    try {
      const res = await fetch(`${getFullUrl(API_ENDPOINTS.ORDERS_ACTIVE_SUMMARY)}?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data?.orders) ? data.orders : [];
      setOrders(list);

      // Перевіряємо, чи прилетіло нове непрочитане повідомлення від адміна (поза /profile і /admin)
      const currentSeen = getSeenAdminMsgs();
      setSeenMap(currentSeen);
      const path = locationPathRef.current || '';
      if (!path.startsWith('/profile') && !path.startsWith('/admin')) {
        const unreadOrder = list.find(
          (o) => Number(o.last_admin_msg_id || 0) > Number(currentSeen[String(o.id)] || 0)
        );
        if (unreadOrder && !toastedMsgIdsRef.current.has(unreadOrder.last_admin_msg_id)) {
          toastedMsgIdsRef.current.add(unreadOrder.last_admin_msg_id);
          toast(
            (toastObj) => (
              <div
                onClick={() => {
                  toast.dismiss(toastObj.id);
                  navigate(`/profile?tab=orders&order_id=${unreadOrder.id}`);
                }}
                className="flex items-center gap-3 cursor-pointer"
              >
                <span className="text-lg">💬</span>
                <div className="text-xs leading-snug">
                  <div className="font-black text-white">
                    {t('ticketAlert.newMessageTitle', {
                      id: unreadOrder.id,
                      defaultValue: `У вас є нове повідомлення в замовленні #${unreadOrder.id}`,
                    })}
                  </div>
                  <div className="text-amber-400 font-bold mt-0.5">
                    {t('ticketAlert.openChatBtn', 'Відкрити чат')} →
                  </div>
                </div>
              </div>
            ),
            {
              duration: 7000,
              style: {
                background: '#0f172a',
                border: '1px solid rgba(245, 158, 11, 0.5)',
                color: '#fff',
              },
            }
          );
        }
      }
    } catch {}
  }, [isLoggedIn, user?.id, navigate, t]);

  // Завантаження при вході, зміні сторінки та раз на 20 сек (тільки коли вкладка активна)
  useEffect(() => {
    if (!isLoggedIn || !user?.id) {
      setOrders([]);
      return;
    }
    refreshSummary();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshSummary();
    }, 20000);
    return () => clearInterval(timer);
  }, [isLoggedIn, user?.id, location.pathname, refreshSummary]);

  // Миттєва синхронізація, коли клієнт прочитав чат у OrderTicketChat
  useEffect(() => {
    const onSeenUpdate = () => setSeenMap(getSeenAdminMsgs());
    window.addEventListener('ticket-seen-updated', onSeenUpdate);
    return () => window.removeEventListener('ticket-seen-updated', onSeenUpdate);
  }, []);

  const unreadOrders = orders.filter(
    (o) => Number(o.last_admin_msg_id || 0) > Number(seenMap[String(o.id)] || 0)
  );
  const hasUnreadAdminMsg = unreadOrders.length > 0;
  const focusOrder = unreadOrders[0] || orders[0] || null;

  return (
    <ActiveTicketContext.Provider
      value={{
        activeCount: orders.length,
        orders,
        focusOrder,
        hasUnreadAdminMsg,
        unreadCount: unreadOrders.length,
        refreshSummary,
      }}
    >
      {children}
    </ActiveTicketContext.Provider>
  );
};

export const useActiveTicket = () => useContext(ActiveTicketContext);
