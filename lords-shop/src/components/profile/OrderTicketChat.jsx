import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MessageCircle, Loader2, Send, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { API_URL } from '../../config/api';
import { useOrderChatSocket } from '../../hooks/useOrderChatSocket';
import { markTicketAdminMsgSeen } from '../../context/ActiveTicketContext';

/**
 * Відокремлений компонент чату замовлення для клієнта (Profile -> Мої замовлення).
 * Працює миттєво через WebSockets без polling-навантаження кожні 2 сек.
 */
const OrderTicketChat = ({
  order,
  initialMessages,
  onMessagesChange,
  onOrderStatusUpdate,
}) => {
  const { t } = useTranslation();
  const [messages, setMessages] = useState(() => initialMessages || []);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(!initialMessages || initialMessages.length === 0);
  const [isSending, setIsSending] = useState(false);
  const listRef = useRef(null);

  const isClosed = order.status === 'completed' || order.status === 'cancelled';

  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const fetchChatHistory = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/orders/${order.id}/chat?t=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data);
        if (onMessagesChange) onMessagesChange(order.id, data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [order.id, onMessagesChange]);

  useEffect(() => {
    fetchChatHistory(Boolean(initialMessages && initialMessages.length > 0));
  }, [order.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scrollToBottom();
    // Позначаємо адмінські повідомлення цього тікета як прочитані, щойно клієнт відкрив чат
    const maxAdminId = messages.reduce(
      (max, m) => (m?.sender === 'admin' && Number(m.id || 0) > max ? Number(m.id) : max),
      0
    );
    if (maxAdminId > 0) {
      markTicketAdminMsgSeen(order.id, maxAdminId);
    }
  }, [messages, order.id, scrollToBottom]);

  const appendUniqueMessage = useCallback((incoming) => {
    if (!incoming) return;
    setMessages((prev) => {
      if (incoming.id && prev.some((m) => m.id === incoming.id)) return prev;
      const next = [...prev, incoming];
      if (onMessagesChange) onMessagesChange(order.id, next);
      return next;
    });
  }, [order.id, onMessagesChange]);

  const { isConnected } = useOrderChatSocket(isClosed ? null : order.id, {
    onMessage: appendUniqueMessage,
    onStatusChange: (newStatus) => {
      if (onOrderStatusUpdate) onOrderStatusUpdate(order.id, newStatus);
      if (newStatus === 'completed' || newStatus === 'cancelled') {
        fetchChatHistory(true);
      }
    },
    onReconnect: () => fetchChatHistory(true),
  });

  // Легкий страховий sync раз на 15 сек тільки якщо WebSocket тимчасово не в мережі
  useEffect(() => {
    if (isClosed || isConnected) return;
    const fallbackTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchChatHistory(true);
    }, 15000);
    return () => clearInterval(fallbackTimer);
  }, [isClosed, isConnected, fetchChatHistory]);

  const handleSend = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    try {
      const res = await fetch(`${API_URL}/api/orders/${order.id}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: trimmed, is_secret: false }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setInputText('');
        if (data?.message) {
          appendUniqueMessage(data.message);
        } else {
          fetchChatHistory(true);
        }
      } else {
        toast.error(t('common.error', 'Помилка відправки'));
      }
    } catch (e) {
      console.error(e);
      toast.error(t('common.error', 'Помилка відправки'));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="border-t border-zinc-800 pt-8">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h4 className="text-lg font-black text-white flex items-center gap-3">
          <MessageCircle className="w-6 h-6 text-amber-500" />
          {t('profile.orders.supportChat', 'Чат підтримки')}
        </h4>
        {!isClosed && (
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
              isConnected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
            }`}
          >
            {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isConnected ? 'Live' : 'Sync'}
          </span>
        )}
      </div>

      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 md:p-6 flex flex-col h-[450px] shadow-inner relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-[60px] pointer-events-none" />

        <div ref={listRef} className="flex-1 overflow-y-auto pr-2 space-y-4 mb-4 flex flex-col relative z-10 custom-scrollbar">
          {isLoading && messages.length === 0 ? (
            <div className="flex justify-center items-center h-full">
              <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
            </div>
          ) : messages.length > 0 ? (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`max-w-[85%] rounded-2xl px-5 py-3 ${
                  msg.sender === 'user'
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-zinc-950 self-end rounded-br-sm shadow-md'
                    : msg.sender === 'system'
                      ? 'bg-zinc-800/50 text-zinc-400 self-center text-center text-xs border border-zinc-700 w-full'
                      : 'bg-zinc-900 border border-zinc-700 text-white self-start rounded-bl-sm'
                }`}
              >
                <div className="whitespace-pre-wrap text-sm font-medium">{msg.text}</div>
                {msg.sender !== 'system' && (
                  <div className={`text-[10px] mt-2 font-bold ${msg.sender === 'user' ? 'text-amber-950/60 text-right' : 'text-zinc-500'}`}>
                    {msg.created_at ? new Date(msg.created_at).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) : ''}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="m-auto text-zinc-600 text-sm font-medium">
              {t('profile.orders.chatEmpty', 'Немає повідомлень. Напишіть щось, щоб почати діалог!')}
            </div>
          )}
        </div>

        {!isClosed ? (
          <div className="flex gap-3 items-center bg-zinc-900 p-2 pl-4 rounded-2xl border border-zinc-800 relative z-10 focus-within:border-amber-500/50 transition-colors">
            <input
              type="text"
              placeholder={t('profile.orders.chatPlaceholder', 'Напишіть повідомлення...')}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
              className="flex-1 bg-transparent border-none outline-none text-sm text-white placeholder:text-zinc-600"
            />
            <button
              type="button"
              disabled={isSending || !inputText.trim()}
              onClick={handleSend}
              className="w-12 h-12 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-zinc-950 rounded-xl flex items-center justify-center transition-all shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:scale-105"
            >
              {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </div>
        ) : (
          <div className="text-center p-4 bg-zinc-900 border border-zinc-800 rounded-2xl text-zinc-500 text-xs font-bold uppercase tracking-wider relative z-10">
            {t('profile.orders.ticketClosed', 'Тікет закрито')} ({t('profile.orders.orderNum', 'Замовлення #')}{order.id}{' '}
            {order.status === 'cancelled'
              ? t('profile.orders.status.cancelled', 'скасовано')
              : t('profile.orders.status.completed', 'завершено')})
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderTicketChat;
